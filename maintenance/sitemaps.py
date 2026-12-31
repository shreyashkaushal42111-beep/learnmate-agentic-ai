"""Use sitemap links published by the institution when the home page has no documents."""
import re,collections,json,html,concurrent.futures,sys
from pathlib import Path
from urllib.parse import urlsplit,unquote
from discover import Site,public,classified,ROOT,OMIT

def scan(host):
    site=Site(host,1.6)
    page='https://'+host+'/'
    try:
        if not site.allowed(page):
            return host,[],[]
        maps=list(site.policy[host].site_maps() or [])
        portals,docs={},{}
        for _ in range(4):
            if not maps:
                break
            sitemap=maps.pop(0)
            if not public(sitemap,site.domain) or sitemap.endswith('.gz'):
                continue
            result=site.fetch(sitemap)
            if not result:
                continue
            base,_,raw=result
            links=[html.unescape(x.strip()) for x in re.findall(r'<loc>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</loc>',raw.decode('utf-8','ignore'))]
            for url in links:
                if not public(url,site.domain):
                    continue
                path=unquote(urlsplit(url).path)
                if re.search(r'\.xml$',path):
                    if re.search('post|page|curricul|syllab|course|paper|academic',path,re.I):
                        maps.append(url)
                    continue
                label=' '.join(re.sub(r'[-_/]+',' ',path.rstrip('/').split('/')[-1]).split())
                tag=classified(' '.join(re.sub(r'[-_/]+',' ',path).split()))
                if not tag or OMIT.search(label) or not label or len(label)>150:
                    continue
                if path.lower().endswith('.pdf'):
                    docs[url]=[tag,label[:-4],url,base]
                elif classified(label):
                    portals[url]=[label.capitalize(),url]
        seeds=sorted(portals.values(),key=lambda x:(classified(x[0])!='pyq',len(x[0])))[:18]
        result=[host,seeds,list(docs.values())]
        if seeds:
            _,more,items=site.collect(seeds,4)
            result[1]+=more
            result[2]+=items
        return result
    except Exception:
        return host,[],[]
    finally:
        site.session.close()

if __name__=='__main__':
    src=Path(sys.argv[1])
    dest=Path(sys.argv[2])
    prior={json.loads(s)[0] for s in dest.read_text(encoding='utf8').splitlines()} if dest.exists() else set()
    items=[json.loads(s) for s in src.read_text(encoding='utf8').splitlines() if s.endswith(']')]
    todo=[h for h,portals,docs in items if not docs and h not in prior]
    with dest.open('a',encoding='utf8') as fp,concurrent.futures.ThreadPoolExecutor(12) as ex:
        for row in ex.map(scan,todo):
            print(json.dumps(row,ensure_ascii=False),file=fp,flush=True)
    print(len(todo))
