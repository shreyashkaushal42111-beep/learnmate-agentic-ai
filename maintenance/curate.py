"""Build small per-institution shards of public syllabus and past-paper metadata.

Rebuild from discovery snapshots in chronological order. No PDF is published.
"""
import argparse
import collections
import json
import re
from urllib.parse import urlsplit,unquote
from pathlib import Path

from discover import ROOT, SYLLABUS, OMIT, COURSE, public, compact

REJECT = re.compile(r'(?i)personal|holiday|bonafide|application|admission|admit.card|curriculum.vitae|meeting|committe|consent|exempt|attendance|gazette|gazzett|vacanc|press (?:note|release)|recruit|interview|merit|short.list|helpdesk|contact|photograph|doctoral.research|hostel|accredit|self.study|anti.ragging|performance.report|expenditure|resum[eé]|eligib|presentation|timetable|date.?sheet|answer.?key|provisional|guidelines?|order.no|invitation|last.date|address|suspension|disclos|applicant|electoral|election|nomination|convocation|scholar|candidat|students?.list|list.of.students|non.teaching|teaching.staff|details.of|roll.no|scholarship|prospectus|brochure|webinar|empanel|advertis|instruct|vacation|participat|academic.calendar|calendar|activity.report|staff|roster|curricular.activ|bank.account|banking.details|tution|tuition|stipend|regulation[s]?\b|equivalence|registration|certificat[e]|syllabus.for.entrance|entrance.exam|merit.list|selection.list|counselling|result|abstract|circular.|(?:exam|revised).schedule|ph\.?d\.?.(?:entrance|admi)|interview|former.student|staff|faculty.profile|financial.trans|advt|form.no|examination.form|code.of.conduct|security.deposit|workshop|tender|notifications?|data.sheet|administrat.?(?:ion|ive).(?:order|officer)|appointment|proposal|guidance|exam.centre|affiliation|hallticket|online.form|identity|annual.report|campus.news|advisory|quotations?|priority.list|question.paper.design|pattern.of|blueprint|sample|specimen|model.question|question.paper.pattern|question.pattern|mock|(?:^|\W)(?:invitation|memorandum|minutes|nad|iqac|nirf|naac|rti|ugc|affidavit|eoi|rate|iep|exam.form|scheme of evaluation|criteria|notice|fee[s]?|cgpa|cv|iqr|vacant|udise|news|rule[s]?|vacancies|calendar|rescheduled|postponed|ordinance|format|budget|download.form|undertaking|instructions|doctoral|phd|aqar|research.programme|list.of|exam.cent(?:er|re)|convocation|migration|resume|application.form|attendance)(?:\W|$)|(?:विज्ञप्ति|प्रवेश|सूचना|परिणाम|परीक्षा कार्यक्रम)')
PAPER = re.compile(r'(?i)qbank/|qbank |old.{0,10}q(?:uestion)?[ _-]?p|(?:prev(?:ious)?|old|past)[ ._-]*(?:year|papers?)|(?:question|old|prev|year|exam)(?:s)?[ ._-]*papers?|पुराने प्रश्न|\bqpapers?\b|(?:^|[ /])(?:pyqs?|oqp|pqp|qp)(?:$|\W)')
PROGRAM = re.compile(r'(?i)\b(?:MCA|BCA|M..?tech|B..?tech|MBA|BBA|BE|BA|BSc|BCom|MA|MCom|MSc|BPT|BEd|MEd|BDS|MDS|MBBS|BPharm|MPharm|LLB|LLM|BArch|MSW|BBA|UG|PG|Computer|history|anthropology|geography|biology|biotech\w*|engg|physics|chemistry|economics|finance|english|hindi|mathematics|mathematical|commerce|political|botany|zoology|management|mechanical|electrical|electronics|civil|law|psychology|sociology|environmental|arts|science|education|statistics|business|education|sanskrit|tamil|urdu|agricultur\w*|philosophy|informatics|nursing|microbiology|nutrition|physiology|biochemistry|anatomy|genetics)\b')
DULL = re.compile(r'(?i)^(?:(?:click (?:here|to download)|open|view|download(?: now| file)?|details|link|pdf|syllabus|syllabi|question papers?|here|new|more|academics|title|files?)\W*)+$')
SEM = re.compile(r'(?i)\bsem(?:ester)?(?:\b|\d)|\b[1-9](?:st|nd|rd|th)?[. ]?sem')
SUBJECT_CODE = re.compile(r'(?i)\b[a-z]{2,6}[ -]?\d{3,5}[a-z]?\b')


def data_lines(paths):
    for path in paths:
        with path.open(encoding='utf8') as f:
            for line in f:
                if line.endswith('\n'):
                    yield json.loads(line)


def normalized(s):
    return compact(re.sub(r'[_/\\-]+',' ',unquote(s)))


def classify_file(title,url,src):
    path=urlsplit(url).path
    if re.search(r'(?i)news.?letter|model papers?|paper model|pattern of question|question paper format|mentoring|timetable|foundation day|strategic plan|press note|supply order|vacant seats|details of staff|course fee|candidate name|candidate number|privacy policy|student profile|election|dissertation|allotment|tc issued|convocation|prospectus|seating plan|rank list|alumni|objections|annual day|students? database|sports board|fee refund|\b(?:mqp|marksheet|revaluation|rechecking|ph\W*d|mandatory disclosure|letterhead|tenders?|corrigendum|gazette|recruitment|merit|fee|roster|appointment|toppers|biodata|tender|resume|admitcard|viva voce|guidance|circular|datesheet)\b',normalized(title+' '+path)):
        return None
    if not path.lower().endswith('.pdf') or not src.startswith('https://'):
        return None
    filename=normalized(path.split('/')[-1][:-4])
    parent=normalized(urlsplit(src).path)
    file_path=normalized(path)
    data=normalized(title)+' '+filename
    if REJECT.search(data) or OMIT.search(data) or re.search(r'[\x00-\x1f\uFFFD]',title):
        return None
    if re.search(r'(?i)\b(?:mqp|ph d|phd|mphil|nep enablement|tabulation|judgements?|right to public|teaching|sports|ph\.d|gate pass|invitation|uniform|identity|marks|revised date|working paper|development plan|minutes|affiliated college list|student record|students welfare|college list|gazette|grievance|degree certificate|financial|audit|appointment|allotment|eligible|photograph|brochure|documents required|rank list|noc|roll numbers?|financial assistance|contact|governing body|proposal|recruitment|procedure|gazette|ordinances?|council|sports|revised dates|rechecking|staff|rechecking|recheking|qualifications|electoral|endowment|dissertation|participation|mandatory|commencement|deadline|entrance test|convocation)\b',data):
        return None
    if re.search(r'(?i)mqp|entrance|entqp|model.question|sample.question|mphil.admission|phd.entrance|ph.d.admission|pattern.of.question|question.paper.model|question.paper.pattern',parent+' '+file_path):
        return None
    direct=SYLLABUS.search(data)
    scheme=direct or SYLLABUS.search(file_path+' '+parent)
    past=PAPER.search(data+' '+file_path+' '+parent)
    if direct and past and not SYLLABUS.search(parent):
        return None
    if direct:
        kind='syllabus'
    elif past:
        if re.search(r'(?i)paper.style|strategic.plan|university.act|paper.pattern|pattern.*qp|style.of.question|question.pap(?:er|ers).model|(?:^|\W)template\b|question.paper.of.law|example.paper|/entrance',data+' '+file_path):
            return None
        if 'universityofpatanjali.com/' in url and '/exam_papersets/' not in url:
            return None
        if 'ncuindia.edu/' in url or 'bamu.ac.in/' in url:
            return None
        if re.search(r'(?i)(?:admission|ph.d|mphil|pattern|specimen|model[ ._-]?(?:paper|question)|sample)',src):
            return None
        if any(x in url for x in ['bknmu.edu.in/','spav.ac.in/','nludelhi.ac.in/','mits.ac.in/','ddumhsaucg.ac.in/','cbpbu.ac.in/']):
            return None
        if 'bbmku.ac.in' in url and not PAPER.search(data):
            return None
        kind='pyq'
    elif scheme:
        kind='syllabus'
    else:
        return None
    label=compact(re.sub(r'^\W*\d{1,3}[.)\s]+\s*(?=[A-Za-z])','',title))
    label=re.sub(r'(?i)[·\s-]*(?:download(?: now)?|view pdf|\[pdf\]|click here)$','',label).strip()
    if (DULL.fullmatch(label) or len(label)<2 or re.match(r'(?i)^(?:download|↓ click here|click here to download)',label)):
        label=filename
    if kind=='pyq':
        year=re.search(r'(?:^|\D)(20[012]\d)(?:\D|$)',file_path)
        if year and not re.search(r'20[012]\d',label):
            label+=' · '+year[1]
        label=re.sub(r'(?i)\bdownload pdf\b','',label)
        label=re.sub(r'^\d{3,4}\s+(?=[A-Z])','',label).strip()
        if 'universityofpatanjali.com' in url:
            label=filename if len(filename)>5 else label
        if not re.search(r'[a-zA-Z]{3,}',label) and not re.search(r'[\u0900-\u0d7f]',label) and not SUBJECT_CODE.search(label):
            return None
    if DULL.fullmatch(label) or len(label)<2:
        label=filename
    if not re.search(r'(?i)[a-z]{2,}|[\u0900-\u0d7f]',label) or re.fullmatch(r'(?i)(?:\d+ ?|file |view |open |document )*(?:pdf|view|syllabus|download)?',label):
        return None
    if len(label)<2 or DULL.fullmatch(label) or not re.search(r'[^\W\d_]',label) or re.match(r'^[a-f\d]{16,}$',label,re.I):
        return None
    if not (COURSE.search(data) or (kind=='pyq' and (re.search(r'[A-Z]{2}[0-9]{2}[A-Z]{1,3}[0-9]{2}',data) or re.search(r'(?i)qbank|question papers|oldqp',file_path))) or PROGRAM.search(data) or SEM.search(data) or SUBJECT_CODE.search(data) or
            (kind=='pyq' and re.search(r'\b20[012]\d\b',data)) or
            (direct and len(label)>8 and len(label)<140)):
        return None
    if len(filename)<90 and not re.search(r'[a-f\d]{10}',filename,re.I):
        if (SEM.search(filename) and not SEM.search(label)) or (kind=='pyq' and re.search(r'\b20\d\d\b',filename) and not re.search(r'\b20\d\d\b',label)):
            label=label+' · '+filename
    return kind,label[:190]


def collect(paths):
    schools=json.loads((ROOT/'web/universities.json').read_text(encoding='utf8'))
    archives=json.loads((ROOT/'web/academic-links.json').read_text(encoding='utf8'))
    entries={}
    for school in schools:
        key,_,_,host,*_=school
        if host and sum(s[3]==host for s in schools)==1:
            entries.setdefault(host,dict(id=key,host=host,portals={},syllabus={},pyq={}))
            for kind,title,url in archives.get(host,[]):
                if not REJECT.search(title) and not OMIT.search(title) and public(url,host.removeprefix('www.')):
                    entries[host][kind][url]=(title,'')
    for host,portals,docs in data_lines(paths):
        if host not in entries:
            continue
        site=entries[host]
        base=host.removeprefix('www.')
        for title,url in portals:
            if not public(url,base) or OMIT.search(title) or REJECT.search(title) or len(title)>124:
                continue
            label=title+' '+normalized(urlsplit(url).path.split('/')[-1])
            if (SYLLABUS.search(label) or PAPER.search(label)) and len(title)>2 and not re.search(r'(?i)research|entrance|setting|conference|eligibility|question.bank.format|model.paper',label):
                site['portals'][url]=title
        for _,title,url,src in docs:
            if not public(url,base) or not public(src,base):
                continue
            result=classify_file(title,url,src)
            if not result:
                continue
            kind,label=result
            site[kind][url]=(label,src)
    # Keep the previously verified exam collections searchable in this view too.
    old=json.loads((ROOT/'web/papers.json').read_text(encoding='utf8'))
    for kind,school,label,url in old:
        host={'IGNOU':'www.ignou.ac.in','Anna University':'www.annauniv.edu'}.get(school)
        if host in entries and public(url,host.removeprefix('www.')):
            destination='pyq' if kind=='Paper' else 'syllabus'
            entries[host][destination][url]=(label,'')
    return entries


def publish(entries):
    guides=json.loads((ROOT/'maintenance/archive-guides.json').read_text(encoding='utf8'))
    shards=collections.defaultdict(dict)
    counts=collections.Counter()
    for site in sorted(entries.values(),key=lambda v:v['id']):
        code=site['id']
        if not any(site[k] for k in ['syllabus','pyq','portals']):
            continue
        d={'host':site['host']}
        for k in ['syllabus','pyq']:
            rows=[[label,url] for url,(label,_) in site[k].items() if not (k=='pyq' and url in site['syllabus'])]
            d[k]=sorted(rows,key=lambda r:(r[0].casefold(),r[1]))
            counts[k]+=len(rows)
            counts[k+'Sites']+=bool(rows)
        portals=sorted([[title,url] for url,title in site['portals'].items()],key=lambda r:(not bool(PAPER.search(r[0])),r[0]))
        d['portals']=portals[:25]
        shards[code[-2:]][code]=d
        counts['sites']+=1
        counts['docsSites']+=bool(d['syllabus'] or d['pyq'])
    # Third-party guides are kept apart and never eligible for automated retrieval.
    hosts={school[0]:school[3] for school in json.loads((ROOT/'web/universities.json').read_text(encoding='utf8'))}
    for code,links in guides.items():
        shard=shards[code[-2:]]
        item=shard.setdefault(code,{'host':hosts[code],'syllabus':[],'pyq':[],'portals':[]})
        item['guides']=links
    counts['withGuides']=sum(map(len,shards.values()))
    location=ROOT/'web'/'india'
    location.mkdir(exist_ok=True)
    for i in range(100):
        shard=f'{i:02}'
        encoded=json.dumps(shards[shard],ensure_ascii=False,separators=(',',':')).replace('],["','],\n["')
        (location/(shard+'.json')).write_text(encoded+'\n',encoding='utf8')
    print(dict(counts))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('snapshots',nargs='+',type=Path)
    publish(collect(parser.parse_args().snapshots))
