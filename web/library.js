import {online,tutorHost} from "./online.js";

// Schools are partitioned by the last two digits of the institution ID.
// Only the chosen school's shard is requested. Course searches stay on-device.
const libraryCache=new Map();
const archiveBase="https://shreyashkaushal42111-beep.github.io/learnmate-agentic-ai/";
const libraryRoman=["","i","ii","iii","iv","v","vi","vii","viii","ix","x","xi","xii"];
const libWords=["","first","second","third","fourth","fifth","sixth","seventh","eighth","ninth","tenth","eleventh","twelfth"];
const libraryEscape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const degreeName=/^(?:btech|mtech|be|me|bsc|msc|ba|ma|bcom|mcom|bca|mca|bba|mba|bpharm|mpharm|barch|llb|llm|bed|med|mbbs|bds|bpt|bfa|bdes|bvoc|dpharm|msw)$/;

export async function universityLibrary(school){
  const [id,,,host]=school;
  if(!/^U-\d{4,6}$/.test(id))return null;
  const shard=id.slice(-2);
  if(!libraryCache.has(shard)){
    const base=import.meta.url.startsWith("blob:")?archiveBase:import.meta.url;
    const request=fetch(new URL(`india/${shard}.json`,base),{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(14000)})
      .then(r=>{if(!r.ok)throw Error("archive");return r.json();})
      .catch(e=>{libraryCache.delete(shard);throw e;});
    libraryCache.set(shard,request);
  }
  const entry=(await libraryCache.get(shard))[id];
  if(!entry)return null;
  if(entry.host===host)return entry;
  return entry.guides?.length?{host,portals:[],syllabus:[],pyq:[],guides:entry.guides}:null;
}

export function academicTokens(value){
  const cleaned=value.normalize("NFKC").toLowerCase().replace(/\./g,"")
    .replace(/(?:bachelor|master)(?:'s)?\s+(?:of\s+)?(technology|engineering|science|commerce|arts|computer applications?|business administration|education|pharmacy)\b/g,(s,field)=>
      s[0]+({technology:"tech",engineering:"e",science:"sc",commerce:"com",arts:"a",education:"ed",pharmacy:"pharm"}[field]||(field.startsWith("computer")?"ca":"ba")))
    .replace(/\b([bm])\s+(tech|sc|com|ca|ba|ed|pharm|arch)\b/g,"$1$2")
    .replace(/\b(?:cse|comp sci|computer science (?:and |& )?engineering)\b/g,"computer science")
    .replace(/\b(?:ece|electronics (?:and |& )?communication engineering)\b/g,"electronics communication")
    .replace(/\b(?:it|information technology)\b/g,"information technology")
    .replace(/\b(?:maths?|mathematics)\b/g,"mathematics")
    .replace(/\b(?:honours|honors|hons)\b/g,"hons")
    .replace(/\b(?:course|syllabus|degree|and|of|in|programme|program)\b/g," ");
  return cleaned.split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
}

export function listedSemesters(label){
  const result=new Set();
  const line=label.toLowerCase().replace(/[_.():]/g," ").replace(/[–—-]/g," - ");
  const values=[...libraryRoman,...libWords].filter(Boolean).sort((a,b)=>b.length-a.length).join("|");
  const num=`(?:${values}|1[0-2]|[1-9])(?:st|nd|rd|th)?`;
  const group=`${num}(?:\\s*(?:&|,|and|to|-|/)\\s*${num}){0,11}`;
  // “Pt. II & III (Sem III to VI)” describes parts and semesters separately.
  // Prefer numbers following the semester label to prevent part numbers winning.
  const suffix=new RegExp(`\\bsem(?:ester)?s?\\s*(?:-\\s*)?(${group})\\b`,"gi");
  const prefix=new RegExp(`\\b(${group})\\s*(?:-\\s*)?sem(?:ester)?s?\\b`,"gi");
  const matches=[...line.matchAll(suffix)];
  const val=s=>Number(s.replace(/^(\d+)(?:st|nd|rd|th)$/,"$1"))||Math.max(libraryRoman.indexOf(s),libWords.indexOf(s));
  for(const m of matches.length?matches:line.matchAll(prefix)){
    const raw=m[1];
    const terms=raw.split(/\s*(?:&|,|and|to|-|\/)\s*/).map(val);
    for(const n of terms)if(n>0&&n<=12)result.add(n);
    if(terms.length===2&&/(?:\bto\b|-)/.test(raw))for(let n=terms[0];n<=terms[1];n++)result.add(n);
  }
  return [...result].sort((a,b)=>a-b);
}

export function matchPublicDocuments(items,course,semester,codes=[]){
  const words=academicTokens(course),degree=words.find(w=>degreeName.test(w));
  if(!words.length)return [];
  const codeKey=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,"");
  const ids=new Set(codes.map(codeKey).filter(k=>k.length>=5&&/\d/.test(k)));
  const hits=[];
  items.forEach(([title,url],slot)=>{
    const sems=listedSemesters(title);
    if(sems.length&&!sems.includes(Number(semester)))return;
    const labels=academicTokens(title);
    const byCode=ids.size&&Array.from(title.matchAll(/\b(?:[A-Z]{2,7}[- ]?)?\d[A-Z0-9]{2,11}\b/gi),m=>codeKey(m[0])).some(x=>ids.has(x));
    if(!byCode&&degree&&labels.some(w=>degreeName.test(w))&&!labels.includes(degree))return;
    const matches=words.every(w=>labels.includes(w));
    const subjectOnly=degree&&words.length>1&&!labels.some(w=>degreeName.test(w))&&words.filter(w=>w!==degree).every(w=>labels.includes(w));
    if(!matches&&!subjectOnly&&!byCode)return;
    const years=title.match(/\b20[012]\d\b/g)||[];
    const score=(byCode?16:0)+(matches?8:0)+(sems.length===1?4:sems.length?2:0);
    hits.push({title,url,slot,score,year:Math.max(0,...years),includesTerm:sems.length>0,semester:sems.length===1,byCode:!!byCode,full:matches});
  });
  return hits.sort((a,b)=>b.score-a.score||b.year-a.year||a.title.localeCompare(b.title));
}

export function subjectTable(pages,semester){
  // Only join wrapped course titles if a printed code and a trailing marks
  // or credits column bound the row. Never infer subjects from a code alone.
  const code=/\b([A-Z]{2,8}[- ]?\d{3,5}[A-Z]?|[A-Z]{2,6}\d{2}[A-Z]{1,4}\d{2,4})\b/;
  const marks=/(?:^|\s)(?:\d{1,4}(?:\.\d+)?|[-–])(?:\s+(?:\d{1,4}(?:\.\d+)?|[-–])){2,}\s*$/;
  const titleHeader=/\bsem(?:ester)?s?\b/i;
  for(const [index,page] of pages.entries()){
    let target=false,pending="",paper="",parts=0;
    const rows=new Map();
    for(const line of page){
      if(line.length<88&&titleHeader.test(line)&&!/\b(?:exam date|mid semester|semester test|page|credits)\b/i.test(line)){
        const listed=listedSemesters(line);
        if(listed.length){
          target=listed.length===1&&listed[0]===Number(semester);
          pending="";paper="";
          continue;
        }
      }
      if(!target)continue;
      const found=line.match(code);
      if(found){
        paper=found[1];pending=line.slice(found.index+paper.length).trim();parts=0;
      }else if(paper){
        pending+=" "+line;parts++;
      }else continue;
      if(parts>8||pending.length>240||/^(?:total|sub.?total)\b/i.test(line)){paper="";continue;}
      if(!marks.test(pending))continue;
      const label=pending.replace(marks,"").trim().replace(/^[:–\s-]+/,"");
      if(label.length>=3&&label.length<=138&&/\p{L}/u.test(label)&&!/@|https?:|\.com\b|(?:\d[ -]?){9,}/i.test(label)){
        rows.set(paper,paper+" "+label);
      }
      paper="";
    }
    if(rows.size>=2&&rows.size<=36)return {page:index+1,lines:[...rows.values()]};
  }
  return null;
}

export function candidateSubjects(lines){
  const found=new Set();
  for(const line of lines){
    const text=line.replace(/\s+/g," ").replace(/(?:\s+(?:\d+(?:\.\d+)?|[-–])){3,}\s*$/g,"").trim();
    if(text.length<4||text.length>128||!/\p{L}{3}/u.test(text)||/@|https?:|www\.|\b(?:admission|registration|contact|email|candidate|signature|telephone|copyright|phone|address|mobile|session|attendance|roll no|student name|date of birth|faculty|prepared by|approved by|instructor|professor|published by|author|publisher|references?|outcomes?|objective|university|syllabus|question paper|page \d|total credits?)\b/i.test(text))continue;
    if(/(?:\d[ -]?){10,}|^\W*(?:sem(?:ester)?[- :]*(?:[ivx]+|\d+)|[a-z]+ credits?)\W*$/i.test(text))continue;
    found.add(text);
    if(found.size>=200)break;
  }
  return [...found];
}

export function selectedSubjects(lines,selection){
  if(!Array.isArray(selection))return [];
  const ids=new Set(selection.filter(i=>Number.isInteger(i)&&i>0&&i<=lines.length));
  return lines.filter((_,i)=>ids.has(i+1)).slice(0,36);
}

export async function fetchListedSyllabus(id,item,signal){
  const response=await fetch(tutorHost+"/syllabus",{method:"POST",signal,credentials:"omit",referrerPolicy:"no-referrer",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({id,slot:item.slot})});
  if(!response.ok)throw Error(response.status===413?"large":"source");
  if(decodeURIComponent(response.headers.get("X-Source-URL")||"")!==new URL(item.url).href)throw Error("changed");
  return new File([await response.blob()],"syllabus.pdf",{type:"application/pdf"});
}

export function mountLibrary(root,info,tools){
  let current=true,job,debounce;
  const {school,course,semester,match}=info;
  if(!school)return ()=>{};
  const stop=()=>{current=false;clearTimeout(debounce);job?.abort();};
  const alive=()=>current&&root.isConnected;
  const $=selector=>root.querySelector(selector);
  const showLink=(name,url)=>{
    try{
      const link=new URL(url),base=school[3].replace(/^www\./,"");
      if(link.protocol!=="https:"||link.username||link.password||link.port||
        (link.hostname!==base&&!link.hostname.endsWith("."+base)))return "";
      return `<a target="_blank" rel="noopener noreferrer" href="${libraryEscape(link.href)}">${libraryEscape(name)} ↗</a>`;
    }catch{return "";}
  };
  async function read(item,auto=false){
    job?.abort();
    const request=job=new AbortController();
    const area=$(".public-reader");
    const usable=()=>alive()&&request===job;
    area.innerHTML='<p role="status">Reading the university syllabus…</p><button type="button">Stop</button>';
    area.querySelector("button").onclick=()=>{request.abort();job=null;area.replaceChildren();};
    const timer=setTimeout(()=>request.abort(),60000);
    try{
      const file=await fetchListedSyllabus(school[0],item,request.signal);
      const pages=await tools.read(file);
      if(!usable())return;
      const table=subjectTable(pages,semester);
      const range=table?[table.page,table.page]:tools.range(pages,semester);
      const scope=range?pages.slice(range[0]-1,range[1]):pages;
      const lines=table?.lines||candidateSubjects(scope.flat());
      if(!lines.length)throw Error("empty");
      let text=`Course ${course.slice(0,120)}. Semester ${semester}. Source title: ${item.title.slice(0,180)}\n`;
      let limit=0;
      for(const line of lines){
        const row=`${limit+1}) ${line}\n`;
        if(text.length+row.length>5100)break;
        text+=row;limit++;
      }
      let picked=table?.lines||[];
      if(!table&&(range||item.semester)){
        area.querySelector("p").textContent="Finding subject names in the public syllabus…";
        try{
          const summary=await online("subjects",{text},request.signal);
          picked=selectedSubjects(lines.slice(0,limit),summary.lines);
        }catch{/* Selection by the student remains available. */}
      }
      if(!usable())return;
      const from=range?`Pages ${range[0]}–${range[1]}`:`${pages.length} pages`;
      area.innerHTML=`<h4>Check your semester subjects</h4><p>${showLink(item.title,item.url)}</p>
        <p>${from} · ${picked.length?"Suggested lines from the source. Check them before saving.":"Pick the relevant subject lines. Check the semester and regulation."}</p>
        <div class="doc-lines"></div><div class="lineup"><button type="button" class="main-act">Use subjects for AI plan</button>
        <button type="button">Show all lines</button></div><p role="status"></p>`;
      const list=area.querySelector(".doc-lines"),[use,all]=area.querySelectorAll("button"),message=area.querySelector('[role="status"]');
      let expanded=!picked.length;
      list.innerHTML=lines.map((line,i)=>`<label ${!expanded&&!picked.includes(line)?"hidden":""}><input type="checkbox" value="${i}" ${picked.includes(line)?"checked":""}><span>${libraryEscape(line)}</span></label>`).join("");
      all.hidden=expanded;
      all.onclick=()=>{for(const label of list.children)label.hidden=false;all.hidden=true;};
      use.onclick=()=>{
        const chosen=Array.from(list.querySelectorAll("input:checked"),e=>lines[Number(e.value)]);
        if(chosen.length<1||chosen.length>140){message.textContent="Choose 1 to 140 subject lines.";return;}
        const submitted=tools.use(chosen,item.url);
        message.textContent=submitted?"Subjects added. Review your plan below.":"Review the combined list below, then choose Build from my list.";
      };
      if(auto&&tools.canRead()&&table&&picked.length>=2&&picked.length<=18)use.click();
    }catch(e){
      if(!usable())return;
      area.innerHTML=`<p role="status">This source ${e.message==="large"?"is over the reader’s size limit":"couldn’t be read automatically"}. ${showLink("Open the university document",item.url)} or choose another edition. You can also enter the subject names below.</p>`;
    }finally{clearTimeout(timer);}
  }
  async function open(){
    if(!alive())return;
    root.innerHTML='<p role="status">Checking the university library…</p>';
    let entry;
    try{entry=await universityLibrary(school);}catch{if(alive())root.innerHTML="<p>Library unavailable. Try the university links below.</p>";return;}
    if(!alive())return;
    if(!entry){root.replaceChildren();return;}
    const portals=entry.portals.filter(([,href])=>!school[5].some(([,url])=>url===href));
    const total=entry.syllabus.length+entry.pyq.length;
    const guides=(entry.guides||[]).filter(([,url])=>/^https:\/\/(?:shishya\.in|www\.gkpad\.com|universitypaperindia\.com)\/[\w/-]+$/.test(url));
    const guideLinks=guides.map(([label,url])=>`<a target="_blank" rel="noopener noreferrer" href="${libraryEscape(url)}">${libraryEscape(label)} ↗</a>`).join(" ");
    if(!total&&!portals.length&&!guides.length){root.replaceChildren();return;}
    root.innerHTML=`<section class="uni-library">
      <div class="eyeline">${total||portals.length?"University library":"External guides"}</div>
      ${total?`<p>Filter by course, paper code or subject. Check the year and scheme on the source.</p>
      <div class="lib-fields"><input aria-label="Search this university’s documents" placeholder="Course, paper code or subject" maxlength="120" value="${libraryEscape(course)}">
      <button type="button">All documents</button></div>
      <div class="archive-hits"></div><div class="public-reader"></div>`:""}
      ${portals.length?`<details><summary>More university archives</summary><div class="term-sources">${portals.map(([label,url])=>showLink(label,url)).join(" ")}</div></details>`:""}
      ${guideLinks?`<div class="term-sources"><p>Independent guides · availability and accuracy vary.</p>${guideLinks}</div>`:""}
    </section>`;
    if(!total)return;
    const input=$(".lib-fields input"),results=$(".archive-hits");
    function draw(original=false){
      clearTimeout(debounce);job?.abort();job=null;$(".public-reader").replaceChildren();
      const query=input.value.trim(),codes=original?match?.rows.map(r=>r.code)||[]:[];
      const rows=kind=>query?matchPublicDocuments(entry[kind],query,semester,codes):
        entry[kind].map(([title,url],slot)=>({title,url,slot}));
      const lists=[rows("syllabus"),rows("pyq")];
      results.replaceChildren();
      const readable=/(?:^|\.)(?:ac\.in|edu\.in|gov\.in|res\.in|edu)$/.test(school[3]);
      for(const [k,hits] of lists.entries()){
        const section=document.createElement("div");
        section.innerHTML=`<h4>${k?"Past paper links":"Syllabus links"} · ${hits.length}</h4>`;
        if(!hits.length)section.innerHTML+=`<p>${entry[k?"pyq":"syllabus"].length?"No title matches. Try a subject name or paper code.":"No public PDFs indexed in this collection."}</p>`;
        let shown=0;
        const next=document.createElement("button");
        next.type="button";next.textContent="More results";
        const more=()=>{
          for(const item of hits.slice(shown,shown+(shown?12:4))){
            const a=showLink(item.title,item.url);
            if(!a)continue;
            const li=document.createElement("div");
            li.className="archive-file";
            li.innerHTML=`<div>${a}<p>${item.byCode?"Paper code match":item.semester?`Semester ${semester} in title`:item.includesTerm?`Includes semester ${semester}`:"Check semester"}</p></div>`;
            if(!k&&readable&&tools.use){
              const b=document.createElement("button");
              b.type="button";b.textContent="Read syllabus";
              b.onclick=()=>{clearTimeout(debounce);read(item);$(".public-reader").scrollIntoView({block:"nearest"});};
              li.append(b);
            }
            section.append(li);
          }
          shown+=shown?12:4;
          if(shown<hits.length){next.onclick=more;section.append(next);}else next.remove();
        };
        more();results.append(section);
      }
      const first=lists[0][0];
      const specific=first?.includesTerm||academicTokens(course).length>1;
      const single=lists[0].length===1||(first?.includesTerm&&lists[0].filter(x=>x.includesTerm&&x.full).length===1);
      if(original&&!match&&readable&&tools.use&&specific&&first?.full&&single&&academicTokens(course).some(x=>degreeName.test(x))){
        debounce=setTimeout(()=>{if(alive()&&tools.canRead())read(first,true);},950);
      }
    }
    input.oninput=()=>draw();
    $(".lib-fields button").onclick=()=>{input.value="";draw();input.focus();};
    draw(true);
  }
  debounce=setTimeout(open,240);
  return stop;
}
