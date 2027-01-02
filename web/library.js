import {online,tutorHost} from "./online.js";

// Schools are partitioned by the last two digits of the institution ID.
// Only the chosen school's shard is requested. Course searches stay on-device.
const libraryCache=new Map();
const archiveBase="https://shreyashkaushal42111-beep.github.io/learnmate-agentic-ai/";
const libraryRoman=["","i","ii","iii","iv","v","vi","vii","viii","ix","x","xi","xii"];
const libWords=["","first","second","third","fourth","fifth","sixth","seventh","eighth","ninth","tenth","eleventh","twelfth"];
const libraryEscape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const degreeName=/^(?:btech|mtech|be|me|bsc|msc|ba|ma|bcom|mcom|bca|mca|bba|mba|bpharm|mpharm|barch|llb|llm|bed|med|mbbs|bds|bpt|bfa|bdes|bvoc|dpharm|msw|bams|bhms|bms|bsw|bped|mped|bhm|pgdca)$/;

// Public catalogues contain links and bibliographic labels only. The PDF reader
// accepts positions from the university shard, never links from these catalogues.
const collectionCache=new Map();
async function collectionFile(name){
  if(!collectionCache.has(name)){
    const base=import.meta.url.startsWith("blob:")?archiveBase:import.meta.url;
    collectionCache.set(name,fetch(new URL("collections/"+name+".json",base),{
      credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(14000)
    }).then(r=>{if(!r.ok)throw Error("collection");return r.json();})
      .catch(error=>{collectionCache.delete(name);throw error;}));
  }
  return collectionCache.get(name);
}

export function collectionLink(title,href,campusHost=""){
  try{
    const u=new URL(href);
    const base=campusHost.replace(/^www\./,"");
    const campus=base.includes(".")&&(u.hostname===base||u.hostname.endsWith("."+base));
    const outline=u.href.startsWith(archiveBase+"outline.html#")&&/^#U-\d{4,6}\/[\w-]+\/(?:1[0-2]|[1-9])$/.test(u.hash);
    if(u.protocol!=="https:"||u.port||u.username||u.password||
        !campus&&!outline&&!/(?:^|\.)(?:ac\.in|edu\.in|gov\.in)$/.test(u.hostname)&&
        !/^https:\/\/shishya\.in\/universities\/[a-z0-9-]+\/question-papers(?:\/[\w-]+)*\/?$/.test(u.href)&&
        !/^https:\/\/www\.gkpad\.com\/(?:[\w/-]+\/|download\.php\?u=\$[\w-]+\.pdf)$/.test(u.href)&&
        !/^https:\/\/www\.karnatakastudy\.com\/(?:(?:bidar|mandya)-university-(?:bsc|ba|bpa)|papers\/(?:bidar|mandya)\/[a-z0-9-]+)\.html$/i.test(u.href)&&
        !/^https:\/\/www\.(?:vsuonline|kswuonline|tmbuonline)\.com\/(?:(?:papers\/)?[a-z0-9-]+\.html)?$/i.test(u.href)&&
        !/^https:\/\/www\.(?:mpmsuonline|dseuonline)\.com\/(?:(?:papers\/)?[a-z0-9-]+\.html)?$/.test(u.href)&&
        !/^https:\/\/www\.beuconnect\.in\/(?:syllabus|pyq)(?:\/[a-z0-9-]+){0,3}$/.test(u.href)&&
        !/^https:\/\/aiimsbhubaneswar\.nic\.in\/(?:curriculum-new\/|wp-content\/uploads\/(?:2024\/07\/AIIMS-BBSR-(?:MD_MS_MDS-curriculum|DM_MCh-Curriculum)|2025\/09\/(?:Paramedical-Curriculum-2024|MBBS-Curriculum))\.pdf)$/.test(u.href)&&
        u.href!=="https://www.mituniversitysikkim.com/courses/bsc-in-computer-science-and-it"&&
        u.href!=="https://www.nplindia.org/wp-content/uploads/2021/10/f02-Advanced-Course-AcSIR_NPL_Final.pdf"&&
        !/^https:\/\/github\.com\/ashish-3916\/academic_nsut(?:\/tree\/main\/sem%207)?$/.test(u.href)&&
        !/^https:\/\/github\.com\/Disha0611\/NFSU(?:\/blob\/main\/MSc%20Cyber%20Security%20-%20Draft%20Syllabus\.pdf|\/tree\/main\/SEM%20I{1,2}\/Previous%20Year%20Papers)?$/.test(u.href)&&
        !/^https:\/\/www\.odishastudy\.com\/(?:ouhs-|papers\/ouhs\/)[a-z0-9-]+\.html$/i.test(u.href)&&
        !/^https:\/\/dspace\.vblibrarynetwork\.in\/jsp\/handle\/123456789\/\d+$/.test(u.href)&&
        !/^https:\/\/skbuonline\.in\/oldQP\/(?:(?:pgindex|ugsemindex|ugnep|bedindex|otherindex)\.php)?$/.test(u.href)&&
        !/^https:\/\/campusbox\.in\/campus\/pyqs\/(?:#pyq-[a-z-]+)?$/.test(u.href)&&
        !/^https:\/\/github\.com\/MCA-NITW\/Academic(?:\/tree\/main\/Sem-1)?$/.test(u.href)&&
        !/^https:\/\/firstranker\.com\/(?:fr\/[A-Za-z0-9]+\/download-mbbs-hnbumu-[\w-]+|hemwati-nandan-bahuguna-uttarakhand-medical-education-university\/hnbumu-mbbs-[\w-]+\/)$/.test(u.href)&&
        u.href!=="https://bvbcollegebidar.org/wp-content/uploads/2026/09/BCA-5th-and-6th-Sem-Syll.pdf"&&
        !/^https:\/\/ghrstucdn\.s3\.ap-south-1\.amazonaws\.com\/pdf\/scheme\/[\w+-]+\.pdf$/i.test(u.href)&&
        !(/^https:\/\/www\.nmc\.org\.in\/wp-content\/uploads\/[^?#]+\.pdf$/i.test(u.href))&&
        !["drive.google.com","www.mystudentlibrary.in","pyqsearch.in"].includes(u.hostname))return "";
    return `<a target="_blank" rel="noopener noreferrer" href="${libraryEscape(u.href)}">${libraryEscape(title)} ↗</a>`;
  }catch{return "";}
}

export function modelCurricula(index,course,semester,state){
  const words=s=>academicTokens(s).filter(w=>!["nep","cbcs","general","regular"].includes(w)).sort().join(" ");
  const input=words(course);
  const models=index.models.filter(m=>(!m.state||m.state===state)&&m.terms[Number(semester)-1]?.length&&
    m.names.some(n=>words(n)===input)).sort((a,b)=>Number(!!b.state)-Number(!!a.state));
  const tokens=academicTokens(course);
  const subject=tokens.filter(t=>!degreeName.test(t)&&t!=="hons").join(" ");
  const alias={bcom:"commerce",mcom:"commerce",mba:"mba",mbbs:"mbbs",llb:"law",llm:"law",bed:"education",med:"education",msw:"social work education"};
  const target=subject||alias[tokens[0]];
  const subjects=index.subjects.filter(([n])=>target&&academicTokens(n).join(" ").replace("political sciences","political science")===target);
  return {models,subjects};
}

export function paperYear(item){
  const dates=item.title.match(/\b(?:19\d\d|20[0-2]\d)\b/g);
  if(!dates)return 0;
  return Number(item.group?.scope==="Independent"?dates.at(-1):dates[0]);
}

// A paper archive can support revision even when the university hasn't
// published a subject table. Keep different degrees and archive pages apart.
export function revisionTopics(hits,course,semester){
  const query=academicTokens(course);
  if(!query.some(w=>degreeName.test(w)))return null;
  const sets=new Map();
  for(const {title,group,full,semester:exact,broad} of hits){
    if(!full||!exact||broad||group?.provider!=="GKPad · paper listing")continue;
    const parts=title.split(" · ");
    if(parts.length!==4||academicTokens(parts[0]).join(" ")!==query.join(" "))continue;
    if(!/^sem(?:ester)? \d+$/i.test(parts[2])||listedSemesters(parts[2])[0]!==Number(semester))continue;
    if(!/^20\d\d\b/.test(parts[3])||!collectionLink("source",group.source))continue;
    const topic=parts[1].trim();
    if(topic.length<5||topic.length>110||/https?:|^paper \d|^question paper/i.test(topic))continue;
    const key=academicTokens(topic).join(" ");
    if(!key||!/\p{L}{3}/u.test(key))continue;
    if(!sets.has(group.source))sets.set(group.source,new Map());
    const titles=sets.get(group.source);
    if(!titles.has(key))titles.set(key,topic);
  }
  const best=[...sets].sort((a,b)=>b[1].size-a[1].size)[0];
  if(!best||best[1].size<2)return null;
  return {url:best[0],topics:[...best[1].values()].slice(0,12)};
}

export function collectionMatches(groups,kind,query,semester,codes=[]){
  const tokens=academicTokens(query),degree=tokens.find(t=>degreeName.test(t));
  const branch=tokens.length>1&&degree&&tokens.join(" ");
  // When the student names an indexed branch, keep similarly named branches separate.
  const exactBranch=branch&&groups.some(g=>g.branchSpecific&&g.items.some(([label])=>
    academicTokens(label.split(" · ")[0]).join(" ")===branch));
  const hits=[];
  for(const group of groups){
    if(group.kind!==kind&&!(kind==="pyq"&&["collection","listing"].includes(group.kind))&&
        !(kind==="syllabus"&&group.kind==="curriculum"))continue;
    let rows=query?matchPublicDocuments(group.items,query,semester,codes):group.items.map(([title,url])=>({title,url}));
    if(exactBranch&&group.branchSpecific)rows=rows.filter(r=>academicTokens(r.title.split(" · ")[0]).join(" ")===branch);
      if(query&&degree&&!rows.length&&group.kind==="collection"&&!group.branchSpecific){
      // A course-wide collection is explicitly labelled, never a branch match.
      rows=matchPublicDocuments(group.items,degree,semester).map(r=>({...r,broad:true}));
    }
    for(const row of rows)hits.push({...row,group});
  }
  if(!query)return hits;
  return hits.sort((a,b)=>Number(b.byCode||false)-Number(a.byCode||false)||
    Number(b.includesTerm||false)-Number(a.includesTerm||false)||
    Number(a.group.scope==="Independent")-Number(b.group.scope==="Independent")||
    (b.year||0)-(a.year||0));
}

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
    .replace(/\b([bm])\s+(tech|sc|com|ca|ba|ed|pharm|arch|a|e)\b/g,"$1$2")
    .replace(/\b(?:cse|comp sci|computer science (?:and |& )?engineering)\b/g,"computer science")
    .replace(/\b(?:ece|electronics (?:and |& )?communication engineering)\b/g,"electronics communication")
    .replace(/\b(?:it|information technology)\b/g,"information technology")
    .replace(/\b(?:maths?|mathematics)\b/g,"mathematics")
    .replace(/\b(?:honours|honors|hons)\b/g,"hons")
    .replace(/\b(?:course|syllabus|degree|and|of|in|programme|program)\b/g," ");
  return cleaned.split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
}

const semesterPatterns=(()=>{
  const values=[...libraryRoman,...libWords].filter(Boolean).sort((a,b)=>b.length-a.length).join("|");
  const num=`(?:${values}|1[0-2]|[1-9])(?:st|nd|rd|th)?`;
  const group=`${num}(?:\\s*(?:&|,|and|to|-|/)\\s*${num}){0,11}`;
  // “Pt. II & III (Sem III to VI)” describes parts and semesters separately.
  // Prefer numbers following the semester label to prevent part numbers winning.
  const suffix=new RegExp(`\\bsem(?:ester)?s?\\s*(?:-\\s*)?(${group})\\b`,"gi");
  const prefix=new RegExp(`\\b(${group})\\s*(?:-\\s*)?sem(?:ester)?s?\\b`,"gi");
  return {prefix,suffix};
})();

export function listedSemesters(label){
  if(!/sem/i.test(label))return [];
  const result=new Set();
  const line=label.toLowerCase().replace(/([a-z])sem(\d)\b/g,"$1 sem $2").replace(/\bsem(?=\d)/g,"sem ").replace(/[_.():]/g," ").replace(/[–—-]/g," - ");
  const {prefix,suffix}=semesterPatterns;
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
    const matches=words.every(w=>labels.includes(w))||
      (words.length===1&&words[0].length>=4&&/\d/.test(words[0])&&codeKey(title).includes(codeKey(words[0])));
    const wrongLevel=degree&&((degree.startsWith("b")&&labels.includes("pg"))||(degree.startsWith("m")&&labels.includes("ug")));
    const subjectOnly=degree&&!wrongLevel&&words.length>1&&!labels.some(w=>degreeName.test(w))&&words.filter(w=>w!==degree).every(w=>labels.includes(w));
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
  let autoRead=true;
  const stop=()=>{current=false;clearTimeout(debounce);job?.abort();};
  stop.pause=()=>{autoRead=false;job?.abort();job=null;};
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
    root.innerHTML='<p role="status">Checking study materials…</p>';
    const [campus,catalogue]=await Promise.allSettled([
      school?universityLibrary(school):null,collectionFile("index")
    ]);
    if(!alive())return;
    const entry=campus.value||{portals:[],syllabus:[],pyq:[]};
    const index=catalogue.value||{models:[],subjects:[],ids:[]};
    let groups=[],partial=campus.status==="rejected"||catalogue.status==="rejected";
    if(school&&index.ids.includes(school[0])&&/^U-\d{4,6}$/.test(school[0])){
      try{groups=await collectionFile(school[0]);}catch{partial=true;}
    }
    if(!alive())return;
    const promoted=new Set(entry.syllabus.slice(entry.extraStart??entry.syllabus.length).map(r=>r[1]));
    if(promoted.size)groups=groups.map(g=>g.kind==="syllabus"?{...g,items:g.items.filter(r=>!promoted.has(r[1]))}:g);
    const portals=entry.portals.filter(([,href])=>!school[5].some(([,url])=>url===href));
    const total=entry.syllabus.length+entry.pyq.length+groups.reduce((n,g)=>n+g.items.length,0);
    const {models,subjects}=modelCurricula(index,course,semester,school?.[2]);
    const campusLink=(label,url)=>collectionLink(label,url,school?.[3]);
    const archives=groups.filter(g=>g.kind==="archive").map(g=>campusLink(g.scope+" · "+g.provider,g.source)).filter(Boolean);
    const guides=(entry.guides||[]).filter(([,url])=>/^https:\/\/(?:shishya\.in|www\.gkpad\.com|universitypaperindia\.com)\/[\w/-]+$/.test(url));
    const guideLinks=guides.map(([label,url])=>`<a target="_blank" rel="noopener noreferrer" href="${libraryEscape(url)}">${libraryEscape(label)} ↗</a>`).join(" ");
    if(!total&&!portals.length&&!archives.length&&!guides.length&&!partial&&!subjects.length&&!models.length){root.replaceChildren();return;}
    root.innerHTML=`<section class="uni-library">
      <div class="eyeline">Study materials</div>
      ${partial?"<p>Some sources are unavailable. Check the links below or try again later.</p>":""}
      ${total?`<div class="lib-fields"><input aria-label="Search this university’s documents" placeholder="Course, paper code or subject" maxlength="120" value="${libraryEscape(course)}">
      <button type="button">All documents</button></div>
      <div class="archive-hits"></div><div class="public-reader"></div>`:""}
      ${portals.length?`<details><summary>More university archives</summary><div class="term-sources">${portals.map(([label,url])=>showLink(label,url)).join(" ")}</div></details>`:""}
      ${archives.length?`<div class="term-sources">${archives.slice(0,3).join(" ")}</div>`:""}
      ${archives.length>3?`<details><summary>More sources (${archives.length-3})</summary><div class="term-sources">${archives.slice(3).join(" ")}</div></details>`:""}
      ${!match?models.map((m,i)=>`<details class="model-reference" ${!total&&!i?"open":""}>
        <summary>${libraryEscape(m.provider)} · Semester ${Number(semester)}</summary>
        <p>Reference topics only. Check your university’s scheme and add your electives.</p>
        <ul>${m.terms[semester-1].map(t=>"<li>"+libraryEscape(t)+"</li>").join("")}</ul>
        ${collectionLink("View curriculum",m.url)}
        ${tools.use?`<button class="main-act" type="button" data-model="${i}">Use these topics</button>`:""}
      </details>`).join(""):""}
      ${subjects.length&&!models.length&&!match?`<div class="term-sources"><p>General reference · check your university’s scheme.</p>${subjects.map(([title,href,provider])=>collectionLink(provider||"UGC model · "+title,href)).join(" ")}</div>`:""}
      ${guideLinks?`<details><summary>Other study guides</summary><p>Independent sources. Check the syllabus year and exam scheme.</p><div class="term-sources">${guideLinks}</div></details>`:""}
    </section>`;
    for(const b of root.querySelectorAll("[data-model]"))b.onclick=()=>{
      const model=models[b.dataset.model];
      if(!alive()||!collectionLink("source",model.url))return;
      clearTimeout(debounce);job?.abort();job=null;
      $(".public-reader")?.replaceChildren();
      tools.use(model.terms[semester-1],model.url,model.provider);
    };
    if(!total)return;
    const input=$(".lib-fields input"),results=$(".archive-hits");
    function draw(original=false){
      clearTimeout(debounce);job?.abort();job=null;$(".public-reader").replaceChildren();
      const query=input.value.trim(),codes=original?match?.rows.map(r=>r.code)||[]:[];
      const rows=kind=>query?matchPublicDocuments(entry[kind],query,semester,codes):
        entry[kind].map(([title,url],slot)=>({title,url,slot}));
      const official=rows("syllabus");
      const lists=[[...official,...collectionMatches(groups,"syllabus",query,semester,codes)],
        [...rows("pyq"),...collectionMatches(groups,"pyq",query,semester,codes)]];
      results.replaceChildren();
      const readable=school&&/(?:^|\.)(?:ac\.in|edu\.in|gov\.in|res\.in|edu)$/.test(school[3]);
      if(!lists.some(list=>list.length)){
        results.innerHTML="<p>No matching titles. Try a subject or paper code, or open all documents.</p>";
      }
      const reference=$(".model-reference");
      if(reference&&original&&!lists[0].length)reference.open=true;
      const revision=original&&!match&&tools.use&&revisionTopics(lists[1],course,semester);
      if(revision){
        const panel=document.createElement("details");
        panel.open=!lists[0].length;
        panel.innerHTML='<summary>Revise from past papers · Semester '+Number(semester)+'</summary>'+
          '<p>These topics come from independent exam listings and may cover different years or electives. Check them against your current syllabus.</p>'+
          '<ul>'+revision.topics.map(t=>'<li>'+libraryEscape(t)+'</li>').join("")+'</ul>'+
          campusLink("Check paper archive",revision.url)+
          '<button type="button" class="main-act">Build a revision plan</button>';
        panel.querySelector("button").onclick=()=>{
          if(alive())tools.use(revision.topics,revision.url,"past paper revision");
        };
        results.append(panel);
      }
      for(const [k,allHits] of lists.entries()){
        let hits=allHits;
        if(!hits.length)continue;
        const section=document.createElement("div");
        const header=document.createElement("div");
        header.className="paper-filter";
        const heading=document.createElement("h4");
        const countLinks=()=>{heading.textContent=(k?"Past papers and archives":"Syllabi and course outlines")+" · "+hits.length.toLocaleString("en-IN")+" "+(hits.length===1?"link":"links");};
        header.append(heading);countLinks();
        if(k){
          const years=[...new Set(hits.map(paperYear).filter(Boolean))].sort((a,b)=>b-a);
          if(years.length>1){
            const filter=document.createElement("select");
            filter.setAttribute("aria-label","Exam year");
            filter.innerHTML='<option value="">All years</option>'+years.map(y=>`<option>${y}</option>`).join("");
            filter.onchange=()=>{
              hits=filter.value?allHits.filter(h=>paperYear(h)===Number(filter.value)):allHits;
              shown=0;section.replaceChildren(header);countLinks();more();
            };
            header.append(filter);
          }
        }
        section.append(header);
        let shown=0;
        const next=document.createElement("button");
        next.type="button";next.textContent="More results";
        const more=()=>{
          for(const item of hits.slice(shown,shown+(shown?12:4))){
            const g=item.group,a=g?campusLink(item.title,item.url):showLink(item.title,item.url);
            if(!a)continue;
            const li=document.createElement("div");
            li.className="archive-file";
            const scope=item.byCode?"Paper code match":item.semester?`Semester ${semester}`:item.includesTerm?`Includes semester ${semester}`:"Check semester";
            const origin=g?campusLink(g.scope+" · "+g.provider,g.source):"University";
            li.innerHTML=`<div>${a}<p>${origin} · ${item.broad?"Course-wide · ":""}${scope}</p></div>`;
            if(!g&&!k&&readable&&tools.use&&item.slot<5000&&!/token|signature|login|logout|session|register|delete/i.test(item.url)){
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
      const first=official[0];
      const specific=first?.includesTerm||academicTokens(course).length>1;
      const single=official.length===1||(first?.includesTerm&&official.filter(x=>x.includesTerm&&x.full).length===1);
      if(original&&autoRead&&!match&&readable&&tools.use&&specific&&first?.full&&(!promoted.has(first.url)||first.semester)&&single&&academicTokens(course).some(x=>degreeName.test(x))){
        debounce=setTimeout(()=>{if(alive()&&autoRead&&tools.canRead())read(first,true);},950);
      }
    }
    input.oninput=()=>{
      clearTimeout(debounce);job?.abort();job=null;
      $(".public-reader").replaceChildren();results.replaceChildren();
      debounce=setTimeout(()=>{if(alive())draw();},180);
    };
    $(".lib-fields button").onclick=()=>{input.value="";draw();input.focus();};
    draw(true);
  }
  debounce=setTimeout(open,240);
  return stop;
}
