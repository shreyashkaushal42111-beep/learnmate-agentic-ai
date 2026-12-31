"""Find public university materials, keeping the link and its original discovery page.

Run on demand against the checked-in institution directory. Requires requests.
Output is an intermediate JSON Lines file outside the public site, never raw pages.
"""
import argparse
import concurrent.futures
import html
import ipaddress
import json
import re
import socket
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
from urllib.robotparser import RobotFileParser

import requests

ROOT = Path(__file__).resolve().parents[1]
USER_AGENT = 'LearnMate/1.0 (public academic directory; +https://github.com/shreyashkaushal42111-beep/learnmate-agentic-ai)'
SYLLABUS = re.compile(r'syllab|curricul(?:um|a)\b|course[\s_-]*(?:scheme|structure|outline)|पाठ्यक्रम|पाठ्यचर्या|અભ્યાસક્રમ|পাঠ্যক্রম|പാഠ്യപദ്ധതി|பாடத்திட்டம்|ಪಠ್ಯಕ್ರಮ', re.I)
EXAM = re.compile(r'(?:question|previous|old|past|exam(?:ination)?)[\s/_-]*(?:years?[\s/_-]*)?(?:question[\s/_-]*)?papers?|previous[\s/_-]*year[\s/_-]*questions?|old[\s_-]*qp|(?:^|\W)pyq|प्रश्न[\s-]*पत्र|প্রশ্নপত্র|પ્રશ્નપત્ર|ಪ್ರಶ್ನೆಪತ್ರಿಕೆ', re.I)
OMIT = re.compile(r'login|logout|javascript|register|payment|bank.details|verification.of|(?:download|admit).card|cancel|sess(?:ion|id)|token|password|nonce=|delete|\.exe|\.rar|\.zip|\.js$|(?:^|[?&])(?:sid|key|auth|signature|email)=|password|tender|procurement|recruit|advt|workshop|curriculum.vitae|co.curricular|extracurricul|exam(?:ination)?.(?:schedule|form|fees?)|time.?table|date.?sheet|press.release|admission.notice|application.form|convocation|order.no|annual.report|notice.board|placement|committee|meeting|policy|feedback|training|answer.key|mock.test|model.{0,15}paper|sample.{0,15}paper|specimen|paper.setter|question.paper.setting|[\\<>"]', re.I)
COURSE = re.compile(r'(?:\b(?:b|m|ph|d|p\.?g)[.\s_-]?(?:a|s[. ]?c|com|ba|ca|tech|e|ed|s|des|pharm|voc|ph|sw|arch|fa|ds|va|a[. ]?s|pt|hm|ms|at|stat|sc|li[. ]?s[c]?|phil|plan|hmct|dca|law|bb[. ]?s)\b|(?:\b|_)(?:bba|mba|mbbs|bca|mca|llb|llm|phd|ug|pg|nep|fyugp|cbcs|engineering|diploma|bachelor|master|semester|sem[.\s_-]?\d|btech|mtech)(?:\b|_)|बी[. ]?ए)', re.I)
MENU = re.compile(r'^(?:academics?|academic programmes?|academic courses?|exams?|examination(?:s| branch| cell| section| department)?|student corner|central library|library|student resources|programmes offered|downloads?|विद्यार्थी|परीक्षा)\s*$', re.I)
BAD_DOMAIN = {'ac.in','gov.in','edu.in','org.in','nic.in','res.in','co.in','net.in','edu','in','blogspot.com','wordpress.com','wixsite.com','google.com','github.io','weebly.com'}
GENERIC = re.compile(r'^(?:click(?: here)?|download|open|link|details|view|pdf|read more|download pdf|here|view details|download here|view pdf|\d{1,3})\W*$',re.I)


def compact(s):
    return ' '.join(html.unescape(s).split())


class Anchors(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows, self.href, self.text, self.tr, self.title = [], '', [], None, ''

    def handle_starttag(self, tag, raw):
        if tag == 'tr':
            self.tr = []
        if tag == 'a':
            attrs = dict(raw)
            self.href = (attrs.get('href') or '').strip()
            self.title = attrs.get('title') or attrs.get('aria-label') or ''
            self.text = []
        if tag == 'img' and self.href:
            self.text.append(dict(raw).get('alt') or '')

    def handle_data(self, data):
        if self.href:
            self.text.append(data)
        if self.tr is not None and len(self.tr) < 15:
            self.tr.append(data)

    def handle_endtag(self, tag):
        if tag == 'tr':
            self.tr = None
        if tag == 'a' and self.href:
            label = compact(' '.join(self.text)) or compact(self.title)
            if self.tr and (not label or GENERIC.fullmatch(label)):
                label = compact(' '.join(self.tr))
            self.rows.append((label, self.href))
            self.href = ''


def public(url, domain):
    try:
        p = urlsplit(url)
        host = p.netloc
        return (len(url) <= 440 and p.scheme == 'https' and domain not in BAD_DOMAIN
                and re.fullmatch(r'(?:[a-z0-9-]+\.)+[a-z]{2,}', host)
                and (host == domain or host.endswith('.' + domain))
                and not OMIT.search(unquote(url)))
    except ValueError:
        return False


def classified(s):
    return 'pyq' if EXAM.search(s) else 'syllabus' if SYLLABUS.search(s) else ''


class Site:
    def __init__(self, host, delay=1.15):
        self.host = host
        self.domain = host.removeprefix('www.')
        self.policy = {}
        self.last = 0
        self.delay = delay
        self.session = requests.Session()
        self.session.headers.update({'User-Agent':USER_AGENT})

    def get(self, url, cap, pause):
        time.sleep(max(0, self.last + pause - time.monotonic()))
        self.last = time.monotonic()
        with self.session.get(url, stream=True, timeout=(4,7), allow_redirects=False) as r:
            if r.is_redirect:
                return r.status_code, r.headers.get('Location',''), b''
            if r.status_code != 200:
                return r.status_code, '', b''
            if int(r.headers.get('Content-Length') or 0) > cap:
                return 413, '', b''
            body = bytearray()
            for part in r.iter_content(60000):
                body.extend(part)
                if len(body)>cap or time.monotonic()-self.last>22:
                    return 413, '', b''
            return 200, r.headers.get('Content-Type','').lower(), bytes(body)

    def allowed(self, url):
        if not public(url,self.domain):
            return False
        host = urlsplit(url).netloc
        if host not in self.policy:
            self.policy[host] = None
            addresses = socket.getaddrinfo(host,443,type=socket.SOCK_STREAM)
            if not addresses or not all(ipaddress.ip_address(r[4][0]).is_global for r in addresses):
                return False
            robot = 'https://'+host+'/robots.txt'
            for _ in range(3):
                status, location, buf = self.get(robot,512000,self.delay)
                if status in (200,404,410):
                    break
                if not (300<=status<400 and public(urljoin(robot,location),self.domain)
                        and urlsplit(urljoin(robot,location)).netloc in {host,self.domain,'www.'+self.domain}):
                    return False
                robot = urljoin(robot,location)
            else:
                return False
            rp = RobotFileParser()
            rp.parse(buf.decode('utf-8','replace').splitlines())
            self.policy[host] = rp
        rules = self.policy[host]
        if rules is None or not rules.can_fetch('LearnMate',url):
            return False
        rate = rules.request_rate('LearnMate')
        wait = max(self.delay,rules.crawl_delay('LearnMate') or 0,rate.seconds/rate.requests if rate and rate.requests else 0)
        if wait > 8:
            return False
        self.delay = wait
        return True

    def fetch(self,url,cap=2400000):
        for _ in range(4):
            if not self.allowed(url):
                break
            status, mode, data = self.get(url,cap,self.delay)
            if 300<=status<400 and mode:
                url = urljoin(url,mode)
                continue
            if status==200:
                return url,mode,data
            break
        return None

    def collect(self,seeds,limit):
        queue,seen,portals,docs = {},set(),{},{}
        def offer(url,label,kind,priority,depth):
            if url not in seen and (url not in queue or queue[url][0]>priority):
                queue[url]=(priority,label,kind,depth)
        for title,link in seeds:
            if not public(link,self.domain) or OMIT.search(title):
                continue
            kind=classified(title+" "+link)
            if not kind:
                continue
            if re.search(r'\.pdf(?:$|\?)',link,re.I):
                docs[link]=[kind,title,link,'https://'+self.host+'/']
            else:
                offer(link,title,kind,1 if kind=='pyq' else 3,1)
        offer('https://'+self.host+'/','','',2,0)
        for _ in range(limit):
            if not queue or len(docs)>=3000:
                break
            url=min(queue,key=lambda q:queue[q][0])
            _,parent,group,depth=queue.pop(url)
            seen.add(url)
            try:
                response=self.fetch(url)
                if not response:
                    continue
                src,mode,body=response
                seen.add(src)
                if 'html' not in mode and not mode.startswith('text'):
                    continue
                parser=Anchors()
                parser.feed(body.decode('utf8',errors='replace'))
            except Exception:
                continue
            for title,href in parser.rows:
                if href.startswith(('#','javascript:','mailto:','tel:')):
                    continue
                try:
                    link=urljoin(src,href).split('#')[0]
                    if not public(link,self.domain) or link in seen or OMIT.search(title):
                        continue
                    path=unquote(urlsplit(link).path)
                except ValueError:
                    continue
                filename=path.split('/')[-1]
                words=re.sub(r'[_.-]+',' ',filename)
                if not title or GENERIC.fullmatch(title):
                    title=words.removesuffix(' pdf')
                label=compact(title)[:190]
                if not label or '\ufffd' in label:
                    continue
                tag=classified(label+' '+words)
                is_pdf=bool(re.search(r'\.pdf$',path,re.I))
                if is_pdf:
                    kind=tag or group
                    if not kind or OMIT.search(words+' '+label) or len(label)<2:
                        continue
                    if not tag and not (COURSE.search(words+' '+label) or re.search(r'\bsem|(?:19|20)\d\d|\b[a-z]{2,5}[ -]?\d{3}',label+' '+words,re.I)):
                        continue
                    if not tag and parent and COURSE.search(parent) and not COURSE.search(label):
                        label=parent[:75]+' · '+label
                    docs[link]=[kind,label,link,src]
                    if len(docs)>=3000:
                        break
                elif not re.search(r'\.(docx?|pptx?|jpe?g|png|gif|xlsx?)$',path,re.I):
                    if tag:
                        portals[link]=[label,link]
                        if depth<3:
                            offer(link,label,tag,1 if tag=='pyq' else 3,depth+1)
                    elif depth<2 and MENU.fullmatch(label):
                        offer(link,label,'',4,depth+1)
                    elif group and depth<3 and (COURSE.search(label) or re.search(r'^(?:20\d\d|(?:june|dec|may|jan|nov|apr).{1,12}20\d\d)',label,re.I)):
                        offer(link,label,group,2 if group=='pyq' else 5,depth+1)
        self.session.close()
        return [self.host,list(portals.values())[:100],list(docs.values())]


def run():
    ap=argparse.ArgumentParser()
    ap.add_argument('output',type=Path)
    ap.add_argument('--pages',type=int,default=7)
    ap.add_argument('--workers',type=int,default=12)
    args=ap.parse_args()
    schools=json.loads((ROOT/'web/universities.json').read_text(encoding='utf8'))
    done=set()
    if args.output.exists():
        done={json.loads(line)[0] for line in args.output.read_text(encoding='utf8').splitlines()}
    todo={s[3]:s[5] for s in schools if s[3] and s[3] not in done}
    todo=sorted(todo.items(),key=lambda x:(not bool(x[1]),x[0]))
    def collect(row):
        host,seeds=row
        return Site(host).collect(seeds,args.pages)
    with args.output.open('a',encoding='utf8') as out, concurrent.futures.ThreadPoolExecutor(args.workers) as pool:
        jobs=[pool.submit(collect,item) for item in todo]
        for n,job in enumerate(concurrent.futures.as_completed(jobs),1):
            print(json.dumps(job.result(),ensure_ascii=False),file=out,flush=True)
            if n%150==0:
                print(n,flush=True)
    print('Completed',len(todo))


if __name__=='__main__':
    run()
