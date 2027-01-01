// Regenerate campus-specific search hints from published document names.
// A hint only opens a search. It never creates a semester or AI subject list.
import fs from "node:fs";
import {academicTokens} from "../web/library.js";
const web=new URL("../web/",import.meta.url);
const load=name=>JSON.parse(fs.readFileSync(new URL(name+".json",web),"utf8"));
const terms=load("semesters"),library={};
for(let i=0;i<100;i++)Object.assign(library,load("india/"+String(i).padStart(2,"0")));
const extra=new Set(load("collections/index").ids);
const levels="BA MA BSc MSc BCom MCom BTech MTech BE ME BCA MCA BBA MBA MBBS BDS BPharm MPharm BEd MEd LLB LLM BArch BFA BPT BDes BVoc DPharm MSW BAMS BHMS BMS BSW BPEd MPEd BHM PGDCA".split(" ");
const names=new Map(levels.map(label=>[label.toLowerCase(),label]));
const fields=["Computer Science","Physics","Chemistry","Mathematics","Political Science","English","Hindi","Bengali","History","Psychology","Zoology","Botany","Microbiology","Statistics","Biotechnology","Sociology","Economics","Education","Commerce","Agriculture","Nursing","Data Science","Geography","Sanskrit","Law","Mechanical Engineering","Electronics and Communication","Electrical Engineering","Civil Engineering","Information Technology","Chemical Engineering"];
const subjects=fields.map(label=>[label,academicTokens(label)]);
terms.materials={};
for(const [id] of load("universities")){
  const campus=library[id]||{};
  const seen=new Set((terms.programs[id]||[]).flatMap(p=>[p.title,...p.aliases]).map(s=>academicTokens(s).join(" ")));
  const frequency=new Map();
  function offer(label){
    if(!seen.has(academicTokens(label).join(" ")))frequency.set(label,(frequency.get(label)||0)+1);
  }
  const rows=[...(campus.syllabus||[]),...(campus.pyq||[])];
  if(extra.has(id))for(const g of load("collections/"+id))rows.push(...g.items);
  for(const [title] of rows){
    const words=academicTokens(title);
    const degrees=[...new Set(words.filter(w=>names.has(w)))];
    if(degrees.length!==1)continue;
    const key=degrees[0],degree=names.get(key);
    if(["me","be","ma","ba"].includes(key)&&!new RegExp("\\b"+degree.split("").join("[. ]*")+"\\b").test(title))continue;
    offer(degree);
    const rest=words.slice(words.indexOf(key)+1).filter(w=>!["hons","programme","regular","nep","cbcs"].includes(w));
    const field=subjects.find(([,tokens])=>tokens.every((t,i)=>t===rest[i]));
    if(field)offer(degree+" "+(field[0]==="Computer Science"&&["be","me","btech","mtech"].includes(key)&&/\b(?:cse|engineering)\b/i.test(title)?"CSE":field[0]));
  }
  const labels=Array.from(frequency.keys()).sort((a,b)=>frequency.get(b)-frequency.get(a)||a.localeCompare(b,"en"));
  if(labels.length)terms.materials[id]=labels;
}
const output=JSON.stringify(terms).replaceAll('},{"key":','},\n{"key":').replace(/,"(U-\d+\|)/g,',\n"$1');
fs.writeFileSync(new URL("semesters.json",web),output+"\n");
console.log("Search suggestions for",Object.keys(terms.materials).length,"institutions");
