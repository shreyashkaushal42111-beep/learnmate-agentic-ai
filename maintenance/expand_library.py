"""Find additional curriculum and exam links on public departmental pages.

Only traverse university-owned links. Write a local review queue, never publish
automatically. Existing URLs are skipped and a run can be resumed.
"""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
from pathlib import Path
import re
from urllib.parse import urljoin, urlsplit, unquote

from discover import ROOT, Site, Anchors, public, classified, compact, GENERIC, OMIT, COURSE
from curate import classify_file, REJECT

LIBRARY = re.compile(r'(?i)\b(?:central |digital |university )?(?:library|exam(?:ination)?s?|exam(?:ination)? (?:cell|branch)|learning (?:materials|resources)|student (?:downloads|resources)|e-resources|old papers|question bank|institutional repository)\b')
PATH = re.compile(r'(?i)\b(?:academics?|programmes?|programs?|courses?|under ?graduate|post ?graduate|students?|departments?|academic programmes?|schools?|ug|pg|academics? overview)\b')
FORMAT = re.compile(r'(?i)(?:course (?:catalog(?:ue)?|plan|contents?|details?|offering|of study|framework|description|modules?)|programme (?:curricula|structure)|courses? of instruction|structure and syllabus|study scheme|scheme of (?:teaching|studies|courses)|curricular structure|courses? and credits)')
EXAMS = re.compile(r'(?i)\b(?:question (?:paper )?bank|previous (?:year|semester) papers|end sem(?:ester)? papers|past exams|question paper archive|old papers|pyqs?)\b')
BLOCK = re.compile(r'(?i)admi(?:ssion|t)|entrance|research paper|sample|exam result|application|interview|placement|academic calendar|time table|exam schedule|notice|notification|login|staff|faculty profile|office|administrat|tender|conference|patent|hostel|advisory|training|personnel|mandatory disclosure|publication|feedback|minutes|recruit|timetable|dissertat|interview|alumni|survey|faculty member|attendance|brochure|prospectus|election|answer key|marksheet|question paper format|result|model (?:test|question)|job opening|tuition|sports|circular|regulation for|refund')
YEAR = re.compile(r'(?i)\b(?:20[012]\d|sem(?:ester)?s? ?(?:[ivx]+|\d+)|[a-z]{2,6}\d{3,5})\b')
TERM = re.compile(r'(?i)\bsemester\s*(?:[ivx]{1,5}|[1-9])\b|\b(?:[1-9](?:st|nd|rd|th)|[ivx]+)\s+semester\b')
STRIP = re.compile('<(?:script|style|head|nav|footer|header)[^>]*>.*?</(?:script|style|head|nav|footer|header)>',re.I|re.S)


def links(page, body, domain):
    tags = Anchors()
    tags.feed(body.decode('utf8','replace'))
    for label, href in tags.rows:
        if href.startswith(('#','javascript:', 'mailto:', 'tel:')):
            continue
        try:
            link = urljoin(page,href).split('#')[0].strip()
            if link.startswith('http://'):
                link = 'https://' + link[7:]
            if not public(link,domain) or OMIT.search(label):
                continue
            path = unquote(urlsplit(link).path)
        except ValueError:
            continue
        if re.search(r'\.(?:zip|docx?|jpe?g|pptx?|ico|xls[x]?|webp|png|gif|csv|css|js|mp4)$',path,re.I):
            continue
        tail = re.sub('[-_]+',' ',path.split('/')[-1])
        if not label or GENERIC.fullmatch(label):
            label = tail.removesuffix('.pdf')
        if '\ufffd' in label or not label:
            continue
        text = compact(label+' '+tail)
        if BLOCK.search(text) or REJECT.search(label):
            continue
        yield compact(label)[:175],link,text,path.lower().endswith('.pdf')


def scan(school, budget, old, known, seeds):
    key,_,_,host,_,nav=school
    client=Site(host)
    todo={}
    seen=set()
    portals={}
    docs={}
    courses={}
    stats=Counter()

    def enqueue(url,label,kind,rank,depth):
        if url not in seen and public(url,client.domain) and url not in todo:
            todo[url]=(rank,label,kind,depth)

    for n,url in seeds+nav+old.get('portals',[]):
        kind=classified(n+' '+url)
        if not re.search(r'\.pdf(?:\?|$)',url,re.I) and not BLOCK.search(n):
            enqueue(url,n,kind,0 if kind=='pyq' else 3,1)
    enqueue('https://'+host+'/','','',1,0)
    for _ in range(budget):
        if not todo or len(docs)>3600:
            break
        url=min(todo,key=lambda u:todo[u][0])
        rank,title,group,depth=todo.pop(url)
        seen.add(url)
        try:
            result=client.fetch(url)
            if not result:
                stats['skip']+=1
                continue
            src,mode,raw=result
            if 'html' not in mode and not mode.startswith('text'):
                continue
            seen.add(src)
            stats['ok']+=1
            html=raw.decode('utf8','replace')
            content=compact(re.sub('<[^>]*>',' ',STRIP.sub(' ',html)))
            if title and len(content)>300 and not BLOCK.search(title):
                evidence=classified(title+' '+src)
                if len(set(m[0].lower() for m in TERM.finditer(content)))>=2 and re.search(r'(?i)course (?:code|title|name)|credit|syllabus|curricul',content):
                    courses[src]=[title,src,'semester table']
                if (evidence or FORMAT.search(title) or EXAMS.search(title)) and len(title)<130:
                    portals[src]=[title,src]
            for label,link,text,pdf in links(src,raw,client.domain):
                tag=classified(text)
                if not tag and EXAMS.search(text):
                    tag='pyq'
                if not tag and FORMAT.search(text):
                    tag='syllabus'
                if pdf:
                    if link in known or link in docs or not (tag or group):
                        continue
                    item=classify_file(label,link,src)
                    if item:
                        kind,name=item
                        docs[link]=[kind,name,link,src]
                    elif tag and (COURSE.search(text) or YEAR.search(text)) and len(label)>6:
                        docs[link]=[tag,label,link,src]
                    continue
                if link in seen or depth>=4:
                    continue
                if tag:
                    if group==tag and depth>1 and len(todo)>90:
                        continue
                    enqueue(link,label,tag,1 if tag=='pyq' else 3,depth+1)
                elif group and (COURSE.search(text) or YEAR.search(label) or re.match('(?i)^view|^download',label)):
                    enqueue(link,label,group,2 if group=='pyq' else 5,depth+1)
                elif depth<2 and LIBRARY.fullmatch(label):
                    enqueue(link,label,'',4,depth+1)
                elif depth<2 and PATH.fullmatch(label):
                    enqueue(link,label,'',6,depth+1)
                elif depth<3 and COURSE.search(label) and len(label)<110:
                    enqueue(link,label,'',7,depth+1)
        except Exception as exc:
            stats[type(exc).__name__]+=1
        finally:
            if not depth and not stats['ok'] and not todo and host.startswith('www.'):
                enqueue('https://'+client.domain+'/','','',2,1)
    client.session.close()
    return dict(id=key,stats=stats,portals=list(portals.values()),docs=list(docs.values()),courses=list(courses.values()))


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('output',type=Path)
    ap.add_argument('--group',choices=['missing','others','seed'],default='missing')
    ap.add_argument('--seeds',type=Path)
    ap.add_argument('--pages',type=int,default=8)
    ap.add_argument('--workers',type=int,default=12)
    args=ap.parse_args()
    web=ROOT/'web'
    def read(p):
        return json.loads(p.read_text(encoding='utf8'))
    schools=read(web/'universities.json')
    domains=Counter(s[3].removeprefix('www.') for s in schools)
    index={}
    for file in (web/'india').glob('*.json'):
        index.update(read(file))
    assigned=set(read(web/'collections/index.json')['ids'])
    seeds=read(args.seeds) if args.seeds else {}
    done=set()
    if args.output.exists():
        done={json.loads(row)['id'] for row in args.output.read_text(encoding='utf8').splitlines()}
    def run(s):
        key=s[0]
        entry=index.get(key,{})
        known={u for k in ['syllabus','pyq'] for _,u in entry.get(k,[])}
        if key in assigned:
            known.update(u for g in read(web/'collections'/(key+'.json')) for _,u in g['items'])
        return scan(s,args.pages,entry,known,seeds.get(key,[]))
    with args.output.open('a',encoding='utf8') as out, ThreadPoolExecutor(min(20,args.workers)) as pool:
        jobs=[]
        for s in schools:
            key,_,_,host,_,nav=s
            if not host or domains[host.removeprefix('www.')]!=1 or key in done:
                continue
            gap=not nav and key not in index and key not in assigned
            if args.group=='seed' and key not in seeds:
                continue
            if args.group!='seed' and gap!=(args.group=='missing'):
                continue
            jobs.append(pool.submit(run,s))
        for i,job in enumerate(as_completed(jobs),1):
            print(json.dumps(job.result(),ensure_ascii=False),file=out,flush=True)
            if i%100==0:
                print(i,len(jobs),flush=True)
        print('Finished',len(jobs))


if __name__=='__main__':
    main()
