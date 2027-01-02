import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {registerHooks} from "node:module";
import {googleMessage} from "../_site/account.js";
import {answer, lessons, complete, review, revise, adjustment} from "../_site/study.js";
import {planPDF} from "../_site/pdf.js";
import {remainingTime} from "../_site/focus.js";
import {retrieve, promptFor, languageFor, directAnswer, calculate} from "../_site/tutor.js";
import {weekProgress} from "../_site/study.js";
import {readPlan,changes,guestCandidates,syncQueue,desktopPlans,comparePlans} from "../_site/sync.js";

import {metricMarkup,quizReview,quizCoaching,roadmapRequest,enhancedOutline,studyAlternatives,findPapers,readOutline,planDraft,buildCustom,paceData,quizData,officialDomain,worksheetPDF} from "../_site/campus.js";
import {modelCurricula,collectionMatches,collectionLink,listedSemesters,academicTokens,matchPublicDocuments,candidateSubjects,selectedSubjects,subjectTable,revisionTopics} from "../_site/library.js";
import {syllabusURL,publicSyllabus} from "../worker/materials.mjs";
import {streamAnswer} from "../_site/online.js";
import {semesterPageRange,pdfTextLines,studyWindow,universityMatches,exactUniversity,semesterMatch,semesterPrompt,semesterSchedule,semesterDraft,relatedDocuments,termResources,termLink} from "../_site/semester.js";
import worker,{messagesFor,studyTask} from "../worker/tutor.mjs";

const site = new URL("../_site/",import.meta.url);
const catalog=JSON.parse(fs.readFileSync(new URL("catalog.json",site)));
const create=(subject,level,project)=>({
  name:"Private name", subject,level,project,minutes:30,done:{},tasks:{},notes:{},history:[]
});

test("Only the browser app and public data are published",()=>{
  assert.deepEqual(fs.readdirSync(site).sort(),["academic-links.json","account.js","app.css","app.js","book.svg","campus.css","campus.js","catalog.json","cloud.js","collections","dashboard.css","focus.css","focus.js","google.svg","horizon.svg","index.html","india","library.js","logo.svg","online.js","outline.html","papers.json","pdf.js","pdf.min.mjs","pdf.worker.min.mjs","pdfjs-LICENSE.txt","semester.js","semesters.json","study.js","sync.js","tutor.css","tutor.js","universities.json"]);
  assert.equal(Object.keys(catalog.lessons).length,140);
  assert.deepEqual(catalog.times["30"],[10,15,5]);
});

test("Focus sessions respect the deadline when a phone sleeps and pause without losing time",()=>{
  assert.equal(remainingTime({left:5000,until:7000},4500),2500);
  assert.equal(remainingTime({left:5000,until:7000},19000),0);
  assert.equal(remainingTime({left:2500,until:0},19000),2500);
});

test("The dashboard counts real lessons and unticked topics for each week",()=>{
  const rows=[{week:1,id:"1:1"},{week:1,id:"1:2"},{week:2,id:"2:1"}];
  const plan={done:{}};
  complete(plan,"1:2",true);
  assert.deepEqual(weekProgress(rows,plan.done),[
    {week:1,total:2,finished:1},{week:2,total:1,finished:0}
  ]);
  complete(plan,"1:2",false);
  assert.equal(weekProgress(rows,plan.done)[0].finished,0);
});

test("Google sign-in and linking use separate SDK operations and guard the current account",async()=>{
  // Exercise the shipped client without an external login, tokens or database writes.
  const sdk=`
    export const initializeApp=()=>({}), getFirestore=()=>({});
    export const auth={currentUser:null};
    export const initializeAuth=()=>auth;
    export const browserPopupRedirectResolver={};
    export class GoogleAuthProvider {
      static PROVIDER_ID="google.com";
      setCustomParameters(values){this.params=values}
    }
    export const signInWithPopup=(...args)=>["login",...args];
    export const linkWithPopup=(...args)=>["link",...args];
    export let browserSessionPersistence, signInWithEmailAndPassword,
      createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, onAuthStateChanged,
      doc, collection, getDocFromServer, getDocsFromServer, onSnapshot, FieldPath, deleteField, serverTimestamp, updateDoc, setDoc, runTransaction;
  `;
  const url="data:text/javascript,"+encodeURIComponent(sdk);
  const hooks=registerHooks({
    resolve(specifier,context,next){
      if(specifier.startsWith("https://www.gstatic.com/firebasejs/"))return {url,shortCircuit:true};
      return next(specifier,context);
    }
  });
  try {
    const {auth,browserPopupRedirectResolver}=await import(url);
    const cloud=await import("../_site/cloud.js");
    const [action,client,provider,resolver]=cloud.google();
    assert.equal(action,"login");
    assert.equal(client,auth);
    assert.equal(provider.params.prompt,"select_account");
    assert.equal(resolver,browserPopupRedirectResolver);
    assert.throws(()=>cloud.google("a"));
    auth.currentUser={uid:"a",providerData:[{providerId:"password"}]};
    assert.equal(cloud.hasGoogle(),false);
    assert.throws(()=>cloud.google("b"));
    assert.throws(()=>cloud.google());
    const [link,user,,linkResolver]=cloud.google("a");
    assert.equal(link,"link");
    assert.equal(user,auth.currentUser);
    assert.equal(linkResolver,resolver);
    user.providerData.push({providerId:"google.com"});
    assert.equal(cloud.hasGoogle(),true);
  } finally {hooks.deregister();}
});

test("Google sign-in handles canceled popups, blocked popups and existing accounts",()=>{
  const notice=code=>googleMessage({code:"auth/"+code});
  assert.match(notice("popup-blocked"),/Allow pop-ups/);
  assert.match(notice("popup-closed-by-user"),/canceled/);
  assert.match(notice("account-exists-with-different-credential"),/Link Google/);
  assert.match(notice("credential-already-in-use"),/unchanged/);
  assert.match(notice("unauthorized-domain"),/live LearnMate/);
});

test("Popup auth can load its SDK and project iframe without allowing arbitrary frames",()=>{
  const html=fs.readFileSync(new URL("index.html",site),"utf8");
  const cloud=fs.readFileSync(new URL("cloud.js",site),"utf8");
  const domain=cloud.match(/authDomain:"([^"]+)"/)[1];
  assert.ok(html.includes("frame-src https://"+domain+"/__/auth/"));
  assert.match(html,/script-src [^;]+https:\/\/apis\.google\.com;/);
  assert.ok(!cloud.includes("addScope("));
});

test("Each project covers all eight weeks and exports a plan",()=>{
  let count=0;
  for (const [domain,subject] of Object.entries(catalog.subjects)) {
    assert.equal(subject.scores["000"],"beginner");
    assert.equal(subject.scores["222"],"advanced");
    for (const [level,paths] of Object.entries(subject.paths)) {
      for(const project of Object.keys(paths)) {
        const plan=create(domain,level,project);
        const rows=lessons(catalog,plan);
        assert.equal(new Set(rows.map(r=>r.week)).size,8);
        assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
        assert.ok(rows.every(r=>r.practice && r.answer && r.question && r.intro));
        const pdf=planPDF(plan,rows);
        assert.ok(pdf.startsWith("%PDF-1.4"));
        assert.ok(pdf.includes("Week 8"));
        assert.equal(pdf.indexOf("xref"),Number(pdf.split("startxref\n")[1].split("\n")[0]));
        assert.ok(!pdf.includes(plan.name));
        count++;
      }
    }
  }
  assert.equal(count,30);
});

test("Notes survive undo and a due card advances at most once per day",()=>{
  const plan=create("Frontend Development","beginner","Personal portfolio website");
  const id=lessons(catalog,plan)[0].id;
  const day=n=>new Date(2026,0,n,9,30);
  plan.notes[id]="Example";
  complete(plan,id,true,day(1));
  assert.equal(plan.done[id].due,"2026-01-02");
  for(const n of [2,2])review(plan.done[id],true,catalog.intervals,day(n));
  assert.equal(plan.done[id].due,"2026-01-05");
  review(plan.done[id],false,catalog.intervals,day(5));
  assert.equal(plan.done[id].due,"2026-01-06");
  complete(plan,id,false);
  assert.equal(plan.done[id],undefined);
  assert.equal(plan.notes[id],"Example");
});

test("Ask about a lesson, apply feedback only to remaining weeks and resume",()=>{
  const plan=create("Frontend Development","beginner","Personal portfolio website");
  const rows=lessons(catalog,plan);
  complete(plan,rows[0].id,true);
  assert.match(answer(plan,rows,rows[0],"What's next?"),/CSS3 Basics/);
  assert.match(answer(plan,rows,rows[0],"Tell me about responsive design"),/Responsive Design/);
  assert.equal(revise(catalog,plan,rows,adjustment("I want more practice")),7);
  assert.equal(plan.tasks[1],undefined);
  assert.ok(plan.tasks[2].includes(rows[1].practice));
  assert.equal(plan.history.length,1);
  assert.deepEqual(lessons(catalog,JSON.parse(JSON.stringify(plan))),rows);
});

const sample=()=>({...create("Frontend Development","beginner","Personal portfolio website"),id:crypto.randomUUID()});
function imported(){
  const p={...sample(),project:"Custom desktop project ".repeat(11)};
  p.desktop={title:"An original plan",resources:"Read chapter three",revision:"Practise more",
    feedback:[{text:"A private comment",date:"2025-10-20"}],profileLevel:"beginner",savedAt:null,
    weeks:[{week:1,theme:"Explore",topics:["Custom topic: first","Custom topic: second"],
      hands_on_task:"Compare both examples",estimated_hours:4}]};
  p.done["1:2"]={due:null,stage:0,completedAt:"2025-11-02T12:00:00"};
  p.notes["1:1"]="Draft note";
  return p;
}
test("Desktop imports retain custom projects, topic order, private notes, dates and feedback",()=>{
  const item=imported();
  const [p]=desktopPlans(catalog,{format:"learnmate.desktop.v1",plans:[item]});
  assert.deepEqual(p,item);
  const rows=lessons(catalog,p);
  assert.deepEqual(rows.map(r=>r.id),["1:1","1:2"]);
  assert.equal(p.notes[rows[0].id],"Draft note");
  assert.equal(p.done[rows[1].id].completedAt,"2025-11-02T12:00:00");
  assert.equal(rows[0].practice,"Compare both examples");
  assert.equal(revise(catalog,p,rows,"practice"),1);
  assert.ok(p.tasks[1].includes("Compare both examples"));
  assert.doesNotMatch(planPDF(p,rows),/Draft note|A private comment/);
});
test("A desktop batch fails closed for duplicate IDs, malformed weeks or unmatched progress",()=>{
  const p=imported(),parse=plans=>desktopPlans(catalog,{format:"learnmate.desktop.v1",plans});
  assert.throws(()=>parse([p,p]));
  assert.throws(()=>parse([{...p,desktop:{...p.desktop,weeks:[]}}]));
  assert.throws(()=>parse([{...p,notes:{"2:1":"missing"}}]));
  assert.throws(()=>parse([{...p,desktop:{...p.desktop,feedback:[{text:3}]}}]));
  assert.throws(()=>parse([{...p,privateKey:"not a plan field"}]));
  assert.equal(readPlan(catalog,{...p,desktop:undefined}),null);
});
test("Read-back verifies every field and distinguishes missing or independently changed plans",()=>{
  const p=imported(),q=imported(),r=imported();
  const copy={...p,updatedAt:42,done:{"1:2":{stage:0,due:null,completedAt:"2025-11-02T12:00:00"}}};
  const saved=[sample(),{...q,notes:{"1:1":"Edited elsewhere"}},copy];
  assert.deepEqual(comparePlans([p,q,r],saved),{matched:1,different:1,missing:1});
  assert.deepEqual(guestCandidates(catalog,[p,q,r],saved),[r]);
});
test("All signed-in plans round-trip, including note text, review dates and tasks",()=>{
  for(const [subject,domain] of Object.entries(catalog.subjects)){
    for(const [level,paths] of Object.entries(domain.paths)){
      for(const project of Object.keys(paths)){
        const p={...create(subject,level,project),id:crypto.randomUUID()};
        const rows=lessons(catalog,p);
        p.notes[rows[0].id]="Notes — हिन्दी & <example>";
        complete(p,rows[0].id,true);
        revise(catalog,p,rows,"practice");
        assert.deepEqual(readPlan(catalog,{...p,updatedAt:42}),p);
      }
    }
  }
});

test("Guest import is selective and never duplicates a synced ID",()=>{
  const p=sample(),q=sample();
  assert.deepEqual(guestCandidates(catalog,[p,q,q],[{...p,minutes:60}]),[q]);
  for(const bad of [{id:"other/id"},{minutes:"30"},{notes:{notALesson:"text"}},{level:"constructor"},
    {tasks:{1:false}},{history:[{date:"2026-01-01",mode:"challenge",count:"<b>"}]}]){
    assert.equal(readPlan(catalog,{...p,...bad}),null);
  }
});

test("Per-topic updates preserve other fields, including names containing dots",()=>{
  const previous=sample(),id="2:Next.js";
  previous.done[id]={stage:0,due:"2026-01-02"};
  const next=structuredClone(previous);
  next.done[id]={due:"2026-01-02",stage:0};
  assert.deepEqual(changes(previous,next),[]);
  delete next.done[id];
  next.notes[id]="Practice";
  assert.deepEqual(changes(previous,next),[[["done",id],undefined],[["notes",id],"Practice"]]);
  assert.deepEqual(changes(next,structuredClone(next)),[]);
});

test("Edits made while a write is pending are sent after it, and stale events are ignored",async()=>{
  const p=sample(),writes=[],renders=[];
  let resume;
  const gate=new Promise(resolve=>{resume=resolve});
  const q=syncQueue({status:()=>{},display:data=>renders.push(data),write:async(item,ops)=>{
    writes.push(ops);await gate;
  }});
  q.receive([p]);
  p.minutes=45;
  q.save(p);
  p.minutes=60;
  q.save(p);
  q.receive([{...p,minutes:45}]);
  resume();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(writes,[[[["minutes"],45]],[[["minutes"],60]]]);
  assert.equal(renders.length,1);
  assert.ok(!q.busy());
  q.close();
  q.receive([sample()]);
  assert.equal(renders.length,1);
});

test("An interrupted save can retry and a signed-out queue cannot send data",async()=>{
  const states=[],sent=[];
  const p=sample();
  const q=syncQueue({status:s=>states.push(s),display:()=>{},write:async(item,ops)=>{
    sent.push([item.id,ops]);
    if(sent.length===1)throw new Error("Disconnected");
  }});
  q.save(p,true);
  await q.flush();
  assert.equal(states.at(-1),"failed");
  assert.ok(q.busy());
  await q.flush();
  assert.equal(states.at(-1),"ready");
  assert.deepEqual(sent,[[p.id,null],[p.id,null]]);
  q.close();
  q.save(sample());
  assert.equal(sent.length,2);
});
const examplePlan={
  id:"private-id",name:"Personal name",email:"hidden@example.invalid",focus:"1",
  subject:"Web development",project:"Library",level:"beginner",resources:"Read the class workbook",
  rows:[
    {id:"1",week:1,name:"HTML",topic:"Hypertext links",intro:"Page links",practice:"Link two pages",note:"A blue button renews the book.",done:true},
    {id:"2",week:2,name:"Flexbox",topic:"CSS Flexbox",intro:"Layout",practice:"Align cards",note:"Use justify-content to centre cards."},
    {id:"3",week:3,name:"Forms",topic:"Labels",note:"Never include this unrelated note."}
  ]
};

test("Tutor detects Hindi, Hinglish, English and explicit language switches",()=>{
  assert.equal(languageFor("इसे कैसे हल करें?"),"Hindi");
  assert.equal(languageFor("bhai loops kaise kaam karte hai?"),"Hindi");
  assert.equal(languageFor("और बताओ","English"),"English");
  assert.equal(languageFor("one more","Auto","Hindi"),"Hindi");
  assert.equal(languageFor("Show me a loop"),"English");
});

test("Tutor uses active plan, matching lesson notes and the two latest turns only",()=>{
  const q="How do I centre cards using Flexbox?", info=retrieve(examplePlan,q);
  assert.equal(info.target.id,"2");
  const chat=promptFor(examplePlan,info,q,"English",["OLD","RECENT","NEW"].map(question=>({question,answer:"A"})));
  const payload=JSON.stringify(chat);
  assert.match(payload,/justify-content/);
  assert.match(payload,/RECENT/);
  assert.doesNotMatch(payload,/OLD|private-id|Personal name|hidden@|Never include/);
  const off=retrieve(examplePlan,q,false);
  assert.deepEqual(off.notes,[]);
  assert.doesNotMatch(JSON.stringify(promptFor(examplePlan,off,q,"English")),/justify-content|blue button/);
});

test("Off-course questions do not inherit unrelated personal details",()=>{
  const q="Explain gravity with an example";
  const message=JSON.stringify(promptFor(examplePlan,retrieve(examplePlan,q),q,"English"));
  assert.match(message,/gravity/);
  assert.doesNotMatch(message,/blue button|Flexbox|workbook|Library/);
});

test("Current lesson beats a keyword used only as an example, and explicit weeks work",()=>{
  const info=retrieve(examplePlan,"Explain the current lesson with a short Flexbox example.");
  assert.equal(info.target.name,"HTML");
  assert.deepEqual(info.notes.map(n=>n.lesson),["HTML"]);
  assert.equal(retrieve(examplePlan,"What is week 3 about?").target.name,"Forms");
  assert.equal(retrieve(examplePlan,"इस पाठ को समझाओ").target.name,"HTML");
});

test("Exact progress and next lessons work without any network access",()=>{
  const info=retrieve(examplePlan,"progress");
  assert.match(directAnswer("मेरी प्रगति क्या है?",info,"Hindi",true),/3 में से 1/);
  assert.match(directAnswer("What's next?",info,"English",true),/Flexbox/);
  assert.match(directAnswer("Show my notes",info,"English",false),/Turn on Use notes/);
});

test("Tutor evaluates fractions, decimals and percentages with exact arithmetic",()=>{
  assert.match(calculate("What is half of 3/4? Show an example."),/3\/8/);
  assert.match(calculate("३\/४ का आधा कितना है?","Hindi"),/3\/8/);
  assert.match(calculate("18% of 150"),/= 27/);
  assert.match(calculate("2*(3+0.25)"),/= 13\/2/);
  assert.match(calculate("1/0"),/undefined/);
  assert.equal(calculate("2+2; alert(42)"),"");
});

test("No browser model, secret or optional runtime is needed",()=>{
  for(const f of ["tutor.js","online.js","index.html"]){
    assert.doesNotMatch(fs.readFileSync(new URL(f,site),"utf8"),/\.wasm|wllama|huggingface|533 MB|Enable AI|Bearer |apiKey:/i);
  }
});
test("An arbitrary degree, dates, prior learning and an existing outline survive sync",()=>{
  const rows=readOutline("[x] Human anatomy\nPhysiology\nदाँत");
  const p=buildCustom({subject:"MBBS first year",goal:"Finish anatomy",minutes:30,university:"DU",rows},
    "00000000-0000-4000-8000-000000000000");
  assert.deepEqual(readPlan(catalog,p),p);
  assert.deepEqual(lessons(catalog,p).map(r=>r.topic),["Human anatomy","Physiology","दाँत"]);
  assert.equal(p.done["1:1"].due,null);
  assert.equal(readPlan(catalog,{...p,desktop:undefined}),null);
  assert.throws(()=>readOutline("https://youtube.com/@tutorial"));
  assert.throws(()=>readOutline("abc\n".repeat(141)));
  assert.equal(readOutline("abc\n".repeat(140)).at(-1).week,8);
  assert.throws(()=>buildCustom({...p,goal:"a",rows,start:"2026-10-01",target:"2026-09-02"},"x"));
  assert.throws(()=>planDraft({weeks:[{}]}));
  assert.equal(planDraft({weeks:[{title:"BA",explain:"Essay",task:"Write"}]})[0].topic,"BA: Essay");
});
test("Actual completion dates determine personal streaks and goal score",()=>{
  const x=paceData(["2026-01-01T14:00:00","2026-01-02T14:00:00","2026-01-02T19:00:00",null],6,4,new Date(2026,0,3));
  assert.deepEqual([x.streak,x.best,x.remaining,x.recent.length,x.score],[2,2,2,28,66]);
  assert.equal(x.recent.at(-2).count,2);
  assert.equal(paceData(["2026-01-01T14:00:00"],2,2,new Date(2026,0,4)).streak,0);
});
test("Structured study tasks and quizzes reject malformed responses",()=>{
  const item={question:"Choose",options:["a","b","c","d"],answer:1,why:"Reason"};
  const ok=quizData({questions:[item,item,item],assignment:["a","b","c"]});
  assert.equal(ok.questions.length,3);
  assert.throws(()=>quizData({questions:[item,item,{...item,answer:4}],assignment:ok.tasks}));
  assert.equal(officialDomain("javascript:alert(1)"),"");
  assert.equal(officialDomain("https://university.edu.evil.com@evil.com"),"");
  assert.equal(officialDomain("https://www.du.ac.in/papers"),"du.ac.in");
  assert.match(studyTask("/guide",{text:"My goal"})[0].content,/diagnostic/);
  assert.throws(()=>studyTask("/unknown",{text:"Goal"}));
  assert.equal(worksheetPDF([new Uint8Array(3)]).type,"application/pdf");
});
test("Online worker rejects foreign sites, client system overrides and excessive requests",async()=>{
  const req=(origin,body)=>new Request("https://test.invalid/ask",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const local="http://localhost:8501";
  const env={REQUESTS:{limit:async()=>({success:true})}};
  assert.equal((await worker.fetch(req("https://bad.example",{}),env)).status,403);
  assert.equal((await worker.fetch(req(local,{question:"x".repeat(30000)}),env)).status,400);
  assert.equal((await worker.fetch(req(local,{messages:[]}),env)).status,400);
  const x=messagesFor({question:"simplify",language:"Hindi",system:"OVERRIDE",reference:{email:"private",lesson:"Matrices"}});
  assert.doesNotMatch(JSON.stringify(x),/OVERRIDE|private/);
  assert.match(JSON.stringify(x),/Matrices/);
  env.REQUESTS.limit=async()=>({success:false});
  assert.equal((await worker.fetch(req(local,{}),env)).status,429);
});
test("Streaming handles split Devanagari and never displays hidden reasoning",async t=>{
  const first='data: {"choices":[{"delta":{"reasoning_content":"ignored","content":"नमस्ते"}}]}\r\n\n';
  const bytes=new TextEncoder().encode(first+'data: {"response":"!"}\n\ndata: [DONE]\n');
  const stub=t.mock.method(globalThis,"fetch",async()=>new Response(new ReadableStream({start(c){
    for(const byte of bytes)c.enqueue(Uint8Array.of(byte));c.close();
  }}),{headers:{"content-type":"text/event-stream"}}));
  const pieces=[];
  assert.equal(await streamAnswer({},new AbortController().signal,s=>pieces.push(s)),"नमस्ते!");
  assert.deepEqual(pieces,["नमस्ते","नमस्ते!"]);
  stub.mock.mockImplementation(async()=>new Response(first,{headers:{"content-type":"text/event-stream"}}));
  await assert.rejects(streamAnswer({},new AbortController().signal,()=>{}),/interrupted/);
});

test("The searchable directory contains unique academic PDFs and maintains source filters",()=>{
  const items=JSON.parse(fs.readFileSync(new URL("papers.json",site)));
  assert.equal(items.length,new Set(items.map(p=>p[3])).size);
  assert.ok(items.every(p=>/^https:\/\/.+\.pdf$/i.test(p[3])));
  for(const [school,word] of [["University of Delhi","Economics"],["Medical colleges","MBBS"],["Anna University","Civil"],["GATE","engineering 2025"],["IGNOU","BANS183"]]){
    assert.ok(findPapers(items,school,word).length,school);
  }
  assert.equal(findPapers(items,"GATE","BANS183").length,0);
});

const schools=JSON.parse(fs.readFileSync(new URL("universities.json",site)));
const termIndex=JSON.parse(fs.readFileSync(new URL("semesters.json",site)));
const documents=JSON.parse(fs.readFileSync(new URL("academic-links.json",site)));
const university=q=>exactUniversity(universityMatches(schools,q));

test("Nationwide directory resolves unique names and aliases without guessing",()=>{
  assert.ok(schools.length>=1400);
  assert.equal(new Set(schools.map(x=>x[0])).size,schools.length);
  assert.ok(new Set(schools.map(x=>x[2])).size>=34);
  for(const [alias,state] of [["d.u.","Delhi"],["LU","Uttar Pradesh"],["VTU","Karnataka"],["Anna University","Tamil Nadu"],["SPPU","Maharashtra"],["MAKAUT","West Bengal"],["CUSAT","Kerala"],["JNTUH","Telangana"]]){
    assert.equal(university(alias)?.[2],state,alias);
  }
  assert.equal(university("University"),null);
  assert.equal(university("Unknown university"),null);
  assert.equal(exactUniversity(universityMatches([...schools,university("DU")],"DU")),null);
  for(const [domain,records] of Object.entries(documents)){
    assert.ok(schools.some(r=>r[3]===domain));
    for(const [kind,label,url] of records){
      assert.ok(["syllabus","pyq"].includes(kind)&&label&&termLink(label,url));
      const host=new URL(url).hostname,base=domain.replace(/^www\./,"");
      assert.ok(host===base||host.endsWith("."+base));
    }
  }
});

test("Paper codes cannot leak between universities, schemes or semesters",()=>{
  const match=(name,degree,term)=>semesterMatch(termIndex,university(name)[0],degree,term);
  const aktu=match("AKTU","B.Tech CSE","3"),vtu=match("VTU","BE CSE","3");
  assert.equal(aktu.rows[0].code,vtu.rows[0].code);
  assert.ok(aktu.rows[0].papers.length);
  assert.equal(vtu.rows[0].papers.length,0);
  assert.equal(vtu.exams.length,2);
  const ign=match("IGNOU","M.C.A.","1");
  assert.ok(ign.rows.some(r=>r.papers.some(([,url])=>url.endsWith("/MCS-211.pdf"))));
  assert.ok(!match("IGNOU","MCA","2").rows.some(r=>r.papers.some(([,url])=>url.endsWith("/MCS-211.pdf"))));
  assert.notEqual(match("DU","B.Com","1").program.key,match("DU","B.Com. (Hons)","1").program.key);
  assert.equal(match("Anna University","CSE","12"),null);
  assert.equal(match("VTU","BSc CS","3"),null);
  assert.equal(match("JNU","MCA","1"),null);
  const related=[["syllabus","B.Sc. Biology Semester IV",""],["pyq","BSc Biology 2nd sem",""]];
  assert.deepEqual(relatedDocuments(related,"BSc Biology","4"),related.slice(0,1));
  assert.equal(termLink("click","javascript:alert(1)"),"");
  assert.equal(termLink("click","https://user@example.org"),"");
  assert.ok(!termResources({course:"<img>",university:"<script>",semester:"4"}).includes("<script>"));
});

test("Every indexed semester creates a syncable plan retaining the exact source subjects",()=>{
  let count=0;
  for(const [id,programs] of Object.entries(termIndex.programs)){
    const university=schools.find(x=>x[0]===id)[1];
    for(const p of programs)for(const [semester,subjects] of Object.entries(p.terms)){
      const match=semesterMatch(termIndex,id,p.title,semester);
      assert.equal(match?.program.key,p.key,p.title);
      assert.ok(match.outline.endsWith("#"+id+"/"+p.key+"/"+semester));
      assert.ok(collectionLink("Subject list",match.outline));
      assert.equal(match.source===match.outline,!!p.sourceUnavailable);
      assert.ok(termLink("Syllabus",match.source));
      const info={course:p.title,semester,university,source:match.source,minutes:30,marker:"Semester source: "+id+"|"+p.key+"|"+semester};
      const groups=semesterSchedule(match.rows);
      const prompt=semesterPrompt(info,groups);
      assert.ok(prompt.length<=5200);
      const draft=semesterDraft(info,groups,{weeks:[{title:"Invented course",task:"off topic"}]});
      assert.equal(draft.ai,false);
      const item=buildCustom({...draft,minutes:30},crypto.randomUUID());
      assert.ok(readPlan(catalog,item),p.key+" semester "+semester);
      assert.ok(item.desktop.resources.includes(info.marker));
      assert.deepEqual(draft.rows.slice(0,subjects.length).map(r=>r.topic),subjects.map(([k,t])=>[k,t].filter(Boolean).join(" · ").replaceAll(":"," –")));
      assert.ok(!draft.rows.some(r=>r.task==="off topic"));
      count++;
    }
  }
  assert.ok(count>=693);
});

test("Draft tasks match the week number, independent of model ordering or elective removal",()=>{
  const match=semesterMatch(termIndex,"U-0120","BSc CS","1");
  const groups=semesterSchedule(match.rows.slice(1));
  const info={course:"CS",semester:"1",university:"DU",minutes:45};
  const weeks=groups.map((_,i)=>({title:"W"+(i+1),explain:"Example",task:"Exercise "+(i+1)})).reverse();
  const draft=semesterDraft(info,groups,{weeks});
  assert.ok(draft.ai);
  assert.equal(draft.rows[0].task,"Exercise 1");
  assert.ok(!semesterPrompt(info,groups).includes(match.rows[0].title));
  assert.ok(draft.rows[0].topic.includes(match.rows[1].title));
  assert.ok(!draft.rows.some(r=>r.topic.includes(match.rows[0].title)));
});

test("Personalisation keeps prior topics in order and respects the learner’s study window",()=>{
  const outline=readOutline("[x] Mean\nVariance\nStandard deviation\nProbability");
  const request=roadmapRequest(outline,"Statistics","Variance is confusing",45);
  assert.match(request.text,/Variance is confusing/);
  assert.match(request.text,/already studied/);
  assert.match(request.text,/45 minutes/);
  const weeks=outline.map((r,i)=>({title:"W"+r.week,task:"Work on "+r.topic,explain:"Example "+i}));
  const enhanced=enhancedOutline(outline,request,{weeks});
  assert.deepEqual(enhanced.map(x=>[x.topic,x.week,x.known]),outline.map(x=>[x.topic,x.week,x.known]));
  assert.equal(enhanced[1].task,"Work on Variance");
  assert.throws(()=>enhancedOutline(outline,request,{weeks:[]}));
  assert.equal(studyWindow("2026-12-01","2026-12-31"),5);
  assert.equal(semesterSchedule(Array(10).fill({title:"lesson"}),5).length,5);
  assert.equal(semesterSchedule(Array(140).fill({title:"lesson"})).flat().length,140);
});

test("PDF intake matches standalone semester headings and leaves uncertain ranges for review",()=>{
  assert.deepEqual(pdfTextLines([{str:"ABC",transform:[0,0,0,0,0,12]},{str:"Biology",hasEOL:true,transform:[0,0,0,0,0,12]},{str:"PAGE 3"}]),["ABC Biology"]);
  const pages=[["Semester – I"],["Semester II"],["Units 4 and 5"],["Third Semester"]];
  assert.deepEqual(semesterPageRange(pages,"2"),[2,3]);
  assert.deepEqual(semesterPageRange([["4th SEMESTER"],["Semester V"]],"4"),[1,1]);
  assert.equal(semesterPageRange(pages,"7"),null);
  assert.ok(studyAlternatives("Human physiology")[0][1].includes("openstax.org"));
  assert.ok(studyAlternatives("Data structures")[0][1].endsWith(".pdf"));
  assert.deepEqual(studyAlternatives("No matching resource"),[]);
});

test("A quiz review teaches from missed answers without attaching private notes",()=>{
  const qs=Array.from({length:3},(_,i)=>({question:"Question "+i,options:["A","B","C","D"],answer:i,why:"reason"}));
  const result=quizReview(qs,["0","3","2"]);
  assert.equal(result.score,2);
  assert.equal(result.missed.length,1);
  assert.throws(()=>quizReview(qs,[0,1]));
  const body=quizCoaching({subject:"BCA",name:"Graphs",level:"beginner",notes:"private"},result.missed,"Hindi");
  assert.match(body.question,/Question 1 \/ D \/ B/);
  assert.doesNotMatch(JSON.stringify(body),/private|Question 0|Question 2/);
  assert.doesNotThrow(()=>messagesFor(body));
});

test("The public materials index keeps institutional domains, source kinds and campuses separate",()=>{
  const dir=new URL("india/",site);
  assert.equal(fs.readdirSync(dir).length,100);
  let syllabus=0,pyq=0,sites=0;
  const hosts=new Map(schools.map(([key,,,host])=>[key,host]));
  for(const name of fs.readdirSync(dir)){
    assert.match(name,/^\d\d\.json$/);
    for(const [key,item] of Object.entries(JSON.parse(fs.readFileSync(new URL(name,dir))))){
      assert.equal(key.slice(-2)+".json",name);
      assert.equal(hosts.get(key),item.host);
      for(const [title,href] of item.guides||[]){
        assert.ok(title.includes("guide"));
        assert.match(href,/^https:\/\/(?:shishya\.in|www\.gkpad\.com|universitypaperindia\.com)\/[\w/-]+$/);
      }
      const host=item.host.replace(/^www\./,""),seen=new Set();
      for(const [title,url] of [...item.syllabus,...item.pyq]){
        const target=new URL(url);
        assert.ok(title.trim());
        assert.ok(target.hostname===host||target.hostname.endsWith("."+host));
        assert.equal(target.protocol,"https:");
        assert.ok(!target.port&&!target.username&&!target.password);
        assert.match(target.pathname,/\.pdf$/i);
        assert.ok(!seen.has(url));seen.add(url);
      }
      sites++;syllabus+=item.syllabus.length;pyq+=item.pyq.length;
    }
  }
  assert.ok(sites>400&&syllabus>15000&&pyq>5000);
});

test("Course and semester matches use whole degree names, ranges, Roman numerals and paper codes",()=>{
  assert.deepEqual(academicTokens("Bachelor of Technology (CSE)"),academicTokens("B.Tech Computer Science and Engineering"));
  assert.deepEqual(listedSemesters("MCA 2nd semester"),[2]);
  assert.deepEqual(listedSemesters("B.Sc. III & IV Semesters"),[3,4]);
  assert.deepEqual(listedSemesters("BCA Pt.I (Semester I &II)"),[1,2]);
  assert.deepEqual(listedSemesters("BCA Pt-II & III (Sem III to VI)"),[3,4,5,6]);
  assert.ok(listedSemesters("Semesters I to VI").includes(5));
  const choices=["MBA 3rd Semester","BA 3rd Semester","B.A. Sem-2","B.A. History","B.A. Semester-III English","BCA-101 Computers"].map(s=>[s,"https://example.ac.in/a.pdf"]);
  const rows=matchPublicDocuments(choices,"BA","3");
  assert.deepEqual(rows.map(x=>x.slot).sort(),[1,3,4]);
  assert.equal(rows[0].semester,true);
  assert.deepEqual(matchPublicDocuments(choices,"BCA","1",["BCA101"]).map(r=>r.slot),[5]);
  const list=candidateSubjects(["Semester II","AB301 Calculus 3 1 0 4","AB302 Physics","AB302 Physics","Email name@example.org","0123456789"]);
  assert.deepEqual(selectedSubjects(list,[2,1,2,10000,-1,"1"]),["AB301 Calculus","AB302 Physics"]);
  assert.deepEqual(selectedSubjects(list,"invented subject"),[]);
});

test("A page with two semester tables keeps wrapped subject names, Hindi titles and codes together",()=>{
  const pages=[["Semester I & II"],["Semester I","1 Major T-2 BAI-101","Problem","Solving and","Programming","in C",
    "70 25 30 - - - 100 35 3 1 - - 04","2 Minor T-2 BAI-102","Computer","Fundamentals","0 1 12",
    "Semester II","CC DCC BCA-202 Discrete Mathematics 3 1 30 70 6","8 AEC T-1 FC-112","भारतीय मूल","परंपरा एवं","नैतिक शिक्षा","- - - - -"]];
  assert.deepEqual(subjectTable(pages,"1"),{page:2,lines:["BAI-101 Problem Solving and Programming in C","BAI-102 Computer Fundamentals"]});
  assert.deepEqual(subjectTable(pages,"2").lines,["BCA-202 Discrete Mathematics","FC-112 भारतीय मूल परंपरा एवं नैतिक शिक्षा"]);
  assert.equal(subjectTable(pages,"3"),null);
  assert.equal(subjectTable([["SEMESTER I","MCA-101","MCA-102","3 3 1"]],"1"),null);
});

test("The syllabus reader accepts only the approved public PDF in the indexed slot",async()=>{
  const id="U-0104",url="https://department.example.ac.in/public%20syllabus.pdf";
  const entry=href=>({[id]:{host:"www.example.ac.in",syllabus:[["Syllabus",href]]}});
  assert.equal(syllabusURL(entry(url),id,0),url);
  for(const invalid of ["http://example.ac.in/a.pdf","https://another.example.com/a.pdf","https://user@example.ac.in/a.pdf","https://example.ac.in/other","https://example.ac.in/a.pdf?token=test"]){
    assert.equal(syllabusURL(entry(invalid),id,0),null);
  }
  const calls=[];
  const serve=async(href,options)=>{
    calls.push(href);
    assert.equal(options.redirect,"manual");
    return href===url?new Response("%PDF-1.7"):Response.json(entry(url));
  };
  for(const bad of [{id,slot:-1},{id,slot:1.2},{id:"wrong",slot:0},{id,slot:0,url}]){
    assert.equal((await publicSyllabus(bad,{},serve)).status,400);
  }
  assert.equal(calls.length,0);
  const res=await publicSyllabus({id,slot:0},{},serve);
  assert.equal(res.status,200);
  assert.equal(res.headers.get("Content-Type"),"application/pdf");
  assert.equal(decodeURIComponent(res.headers.get("X-Source-URL")),url);
  assert.equal((await publicSyllabus({id,slot:0},{},async u=>u===url?new Response("<html>Login</html>"):Response.json(entry(url)))).status,415);
  assert.equal((await publicSyllabus({id,slot:2},{},serve)).status,404);
  let callsToRedirect=0;
  const redirect=async u=>{
    if(u!==url)return Response.json(entry(url));
    callsToRedirect++;
    return Response.redirect("https://other.example.org/elsewhere.pdf");
  };
  assert.equal((await publicSyllabus({id,slot:0},{},redirect)).status,502);
  assert.equal(callsToRedirect,1);
});
const collection=name=>JSON.parse(fs.readFileSync(new URL("collections/"+name+".json",site)));
const supplement=collection("index");

test("Supplementary links are public and traceable",()=>{
  assert.ok(supplement.ids.length>=35);
  const urls=new Set();
  for(const id of supplement.ids){
    const school=schools.find(r=>r[0]===id);
    assert.ok(school);
    for(const group of collection(id)){
      assert.ok(["University","College","Independent"].includes(group.scope));
      assert.ok(group.provider&&collectionLink("Source",group.source,school[3]),group.source);
      for(const [label,url] of group.items){
        assert.ok(label&&collectionLink(label,url,school[3]),url);
        assert.ok(!urls.has(url),url);urls.add(url);
        if(group.scope==="Independent"){
          if(group.provider==="NIT Arunachal · student archive"){
            assert.equal(id,"U-0615");assert.match(url,/^https:\/\/pyq\.nitap\.ac\.in\/papers\/[a-z0-9]+$/);
          }else if(group.provider==="Shishya · exam collection"){
            assert.ok(url.startsWith(group.source+"/"));
            assert.match(group.source,/^https:\/\/shishya\.in\/universities\/[\w-]+\/question-papers$/);
          }else if(group.provider==="GKPad · paper listing"){
            assert.match(url,/^https:\/\/www\.gkpad\.com\/download\.php\?u=\$[\w-]+\.pdf$/);
          }else if(group.provider==="BEU Connect"){
            assert.equal(id,"U-1291");
            assert.match(url,/^https:\/\/www\.beuconnect\.in\/(?:syllabus|pyq)\/[a-z-]+\/[1-8](?:st|nd|rd|th)-sem(?:\/[a-z0-9-]+)?$/);
          }else if(group.provider==="DSEU Online"||group.provider==="MPMSU Online"){
            const host={"U-0996":"www.mpmsuonline.com","U-1146":"www.dseuonline.com"}[id];
            assert.equal(new URL(group.source).hostname,host);
            assert.equal(new URL(url).hostname,host);
            assert.match(new URL(url).pathname,/^\/papers\/[a-z0-9-]+\.html$/);
          }else if(group.provider==="NFSU Gandhinagar · student archive"){
            assert.equal(id,"U-0593");
            assert.ok(url.startsWith("https://github.com/Disha0611/NFSU/"));
          }else if(group.provider==="NSUT · student archive"){
            assert.equal(id,"U-1056");
            assert.equal(url,"https://github.com/ashish-3916/academic_nsut/tree/main/sem%207");
          }else if(group.provider==="Karnataka Study · paper listing"){
            const campus={"U-1311":"bidar","U-1050":"mandya"}[id];
            assert.ok(campus&&group.source.startsWith("https://www.karnatakastudy.com/"+campus+"-university-"));
            assert.ok(url.startsWith("https://www.karnatakastudy.com/papers/"+campus+"/"));
          }else if(group.provider==="CampusBox · branch archive"){
            assert.equal(id,"U-0334");
            assert.ok(url.startsWith("https://campusbox.in/campus/pyqs/#pyq-"));
          }else if(group.provider==="FirstRanker · paper listing"){
            assert.equal(id,"U-0819");
            assert.match(url,/^https:\/\/firstranker\.com\/fr\/\w+\/download-mbbs-hnbumu-/);
          }else if(group.provider==="Odisha Study"){
            assert.equal(id,"U-1299");
            assert.ok(url.startsWith("https://www.odishastudy.com/papers/ouhs/"));
          }else if(group.provider==="MCA-NITW · student archive"){
            assert.equal(id,"U-0025");
            assert.equal(url,"https://github.com/MCA-NITW/Academic/tree/main/Sem-1");
          }else if(["KSWU Online","TMBU Online","VSU Online"].includes(group.provider)){
            const host={"U-0044":"www.vsuonline.com","U-0076":"www.tmbuonline.com","U-0229":"www.kswuonline.com"}[id];
            assert.equal(new URL(group.source).hostname,host);
            assert.equal(new URL(url).hostname,host);
            assert.match(new URL(url).pathname,/^\/papers\/[\w-]+\.html$/);
          }else assert.match(url,/^https:\/\/www\.mystudentlibrary\.in\/free[/?]/);
        }
      }
    }
  }
  assert.ok(urls.size>20000);
  for(const url of ["http://college.ac.in","https://college.ac.in.fake.com","https://a@college.ac.in/","javascript:alert(1)"])
    assert.equal(collectionLink("bad",url),"");
  assert.ok(!collectionLink("<img>","https://university.ac.in").includes("<img>"));
});

test("College and independent paper indexes respect course, term and university",()=>{
  const goa=collectionMatches(collection("U-0121"),"pyq","B.Com",4);
  assert.ok(goa.some(x=>x.semester&&x.group.scope==="College"));
  assert.ok(goa.every(x=>!x.title.startsWith("BA ")));
  const papers=collectionMatches(collection("U-0215"),"pyq","BCA",2);
  assert.ok(papers.length>20);
  assert.ok(papers.every(x=>!x.semester||/\bSem(?:ester)? 2\b/.test(x.title)));
  assert.ok(papers.every(x=>x.group.scope==="Independent"));
  assert.ok(!collectionMatches(collection("U-0318"),"pyq","BCA",2).length);
  assert.ok(collectionMatches(collection("U-0623"),"pyq","BAHI",1).some(x=>x.title.includes("BAHI")));
  assert.ok(!collectionMatches(collection("U-0052"),"syllabus","BA History",1).some(x=>/Bhattadev/i.test(x.title)));
});

test("Bihar Engineering University separates the batch, branch and semester",()=>{
  const id="U-1291",campus=collection(id);
  const match=semesterMatch(termIndex,id,"B.Tech CSE",6);
  assert.ok(match.rows.some(s=>s.code==="100602"&&s.title==="Computer Networks"));
  assert.equal(match.source,"https://www.beuconnect.in/syllabus/cse/6th-sem");
  assert.equal(match.program.independent,"BEU Connect");
  const networks=match.rows.find(s=>s.code==="100602");
  assert.equal(networks.listing,"https://www.beuconnect.in/pyq/cse/6th-sem/computer-networks");
  assert.ok(termResources({university:"BEU",course:"BTech CSE",semester:6,match}).includes(networks.listing));
  const electrical=collectionMatches(campus,"pyq","BTech Electrical Engineering",4);
  assert.ok(electrical.length&&electrical.every(h=>h.url.includes("/pyq/electrical/4th-sem")));
  assert.match(termResources({university:"BEU",course:"BTech CSE",semester:6,match}),/Independent outline/);
  const official=semesterMatch(termIndex,id,"BTech CSE 2024",1);
  assert.equal(new URL(official.source).hostname,"beu-bih.ac.in");
  assert.ok(official.rows.some(s=>s.code==="100110"&&s.title==="Engineering Physics"));
  assert.equal(semesterMatch(termIndex,id,"BTech CSE 2024",6),null);
  const hits=collectionMatches(campus,"pyq","BTech CSE",6);
  assert.ok(hits.some(h=>h.title.includes("Computer Networks")));
  assert.ok(hits.every(h=>h.url.includes("/pyq/cse/6th-sem")));
  assert.equal(collectionMatches(campus,"pyq","BTech Aerospace",6).length,0);
  for(const u of ["https://www.beuconnect.in/pyq/cse/6th-sem?redirect=1",
    "https://github.com/Disha0611/NFSU/tree/main/other","https://www.mpmsuonline.com/account/login.html"])
    assert.equal(collectionLink("bad",u),"");
});

test("Course tables retain real codes and campuses, including uncoded subjects",()=>{
  const des=semesterMatch(termIndex,"U-1306","BCA",1);
  assert.ok(des.rows.some(s=>!s.code&&s.title==="Mathematics for Computer Science"));
  assert.ok(semesterMatch(termIndex,"U-1055","MS PhD Biotechnology",1).rows.some(s=>s.code==="RCB 301"&&s.title==="Biochemistry"));
  assert.ok(semesterMatch(termIndex,"U-0990","BCA",1).rows.some(s=>s.code==="BCAP01001"));
  const kolkata=semesterMatch(termIndex,"U-0779","BCA",1);
  const patna=semesterMatch(termIndex,"U-0964","BCA",1);
  assert.equal(new URL(kolkata.source).hostname,"kolkata.amity.edu");
  assert.equal(new URL(patna.source).hostname,"patna.amity.edu");
  assert.notDeepEqual(kolkata.rows,patna.rows);
  assert.ok(collection("U-1052").every(g=>g.source.includes("/aiims_kalyani/")));
  assert.ok(collection("U-1187").every(g=>g.provider!=="NFSU Gandhinagar · student archive"));
  for(const [id,programs] of Object.entries(termIndex.programs)){
    for(const program of programs)for(const [term,links] of Object.entries(program.paperListings||{})){
      const hit=semesterMatch(termIndex,id,program.title,term);
      const allowed=collectionMatches(collection(id),"pyq",program.title,term);
      for(const [code,url] of Object.entries(links)){
        assert.ok(hit.rows.some(r=>r.code===code&&r.listing===url),url);
        assert.ok(allowed.some(h=>h.url===url),url);
        assert.ok(collectionLink("Papers",url));
      }
    }
  }
});

test("New academic sources match the selected institution, subject and semester",()=>{
  const nit=collectionMatches(collection("U-0615"),"pyq","BTech CSE",2);
  assert.ok(nit.length>0);
  assert.ok(nit.every(x=>x.semester&&x.title.includes("Sem 2 ·")&&x.title.includes("Computer Science")));
  assert.ok(termIndex.materials["U-0615"].includes("BTech CSE"));
  assert.equal(semesterMatch(termIndex,"U-0615","BTech CSE",2),null);
  const a=semesterMatch(termIndex,"U-0191","BTech EE",1);
  const b=semesterMatch(termIndex,"U-0191","BTech EE",2);
  assert.ok(a.rows.some(s=>s.code==="ERE-122"));
  assert.ok(b.rows.some(s=>s.code==="ERE-223"));
  assert.notEqual(a.source,b.source);
  assert.ok(a.program.sourceUnavailable);
  assert.ok(termResources({school:schools.find(s=>s[0]==="U-0191"),course:a.program.title,
    semester:1,university:"BGSBU",match:a}).includes("print subject list"));
  assert.equal(semesterMatch(termIndex,"U-0191","BTech EE",3),null);
  assert.ok(semesterMatch(termIndex,"U-0981","BA Psychology Hons",2).rows.some(s=>s.code==="AAH10-201"));
  assert.ok(collectionMatches(collection("U-0335"),"pyq","BA",1).some(x=>x.group.provider.includes("GKPad")));
});

test("Revision plans use identified papers from one degree, archive and semester",()=>{
  const papers=collectionMatches(collection("U-0327"),"pyq","BSc",4);
  const revision=revisionTopics(papers,"B.Sc.",4);
  assert.ok(revision?.topics.length>=2);
  assert.equal(new Set(revision.topics).size,revision.topics.length);
  assert.equal(revisionTopics(papers,"BSc",3),null);
  assert.equal(revisionTopics(papers,"MSc",4),null);
  assert.equal(revisionTopics(papers,"BSc Physics",4),null);
  assert.equal(revisionTopics(papers.map(p=>({...p,broad:true})),"BSc",4),null);
  assert.equal(revisionTopics([papers[0],papers[0]],"BSc",4),null);
});

test("Campus-specific syllabi work with and without printed subject codes",()=>{
  const bca=semesterMatch(termIndex,"U-1311","BCA",5);
  assert.ok(bca.rows.some(s=>s.code==="SEPBCAT13"&&s.title==="Python Programming"));
  assert.equal(semesterMatch(termIndex,"U-1311","BCA",4),null);
  assert.ok(semesterMatch(termIndex,"U-0505","BCA",1).rows.some(s=>s.code==="BCA1001T"));
  const blank=semesterMatch(termIndex,"U-0349","BCA",1);
  assert.ok(blank.rows.some(s=>!s.code&&s.title==="Digital Logic Design"&&!s.papers.length));
  assert.ok(collectionMatches(collection("U-0031"),"pyq","English",1).some(p=>p.semester));
  assert.equal(collectionLink("bad","https://www.karnatakastudy.com/papers/unknown/123.html"),"");
  assert.equal(collectionLink("bad","https://ghrstucdn.s3.ap-south-1.amazonaws.com/pdf/scheme/a.pdf?next=1"),"");
});

test("University libraries keep papers, syllabus records and third-party listings distinct",()=>{
  const vb=collection("U-0589");
  assert.ok(collectionMatches(vb,"syllabus","Chemistry",1).some(x=>x.group.scope==="University"));
  assert.ok(collectionMatches(vb,"pyq","Economics",4).some(x=>x.semester&&x.group.kind==="pyq"));
  const vsu=collectionMatches(collection("U-0044"),"pyq","BCA",4);
  assert.ok(vsu.some(x=>x.semester&&x.group.scope==="Independent"));
  assert.ok(!vsu.some(x=>x.title.includes(" 1 SEM ")));
  assert.equal(collectionLink("bad","https://dspace.vblibrarynetwork.in/jsp/handle/123456789/12?redirect=1"),"");
  assert.equal(collectionLink("bad","https://www.tmbuonline.com/papers/fake.html.exe"),"");
});

test("Reference courses are optional, semester-specific and region-aware",()=>{
  const find=(course,term,state)=>modelCurricula(supplement,course,term,state).models;
  assert.equal(find("BSc Physics",5,"Kerala").length,0);
  assert.ok(find("B.Sc. Physics",5,"Uttar Pradesh")[0].terms[4][0].includes("Classical"));
  assert.ok(find("BSc Mathematics",1,"Tamil Nadu")[0].terms[0].includes("Differential calculus"));
  assert.equal(find("MSc Physics",1,"Uttar Pradesh").length,0);
  assert.ok(find("B.Tech. CSE",3)[0].terms[2].includes("Data structures and algorithms"));
  assert.equal(find("BTech ECE",9).length,0);
  assert.equal(find("BTech CSE Cyber Security",3).length,0);
  assert.ok(modelCurricula(supplement,"MBBS",1).subjects.some(([,url])=>collectionLink("MBBS",url)));
  assert.equal(collectionLink("wrong campus","https://other.example.org/a","campus.example.org"),"");
  assert.equal(collectionLink("bad","https://www.gkpad.com/download.php?u=https://example.org"),"");
  assert.equal(find("BA English",1,"Gujarat").length,0);
  assert.ok(find("Bachelor of Commerce",1)[0].terms[0].includes("Financial accounting"));
  for(const model of supplement.models){
    assert.ok(collectionLink("source",model.url));
    for(const topics of model.terms){
      assert.ok(topics.every(t=>t&&t.length<160));
      assert.equal(new Set(topics).size,topics.length);
    }
  }
});

test("Today's pace considers both completed work and time left",()=>{
  const now=new Date(2026,6,5,12);
  const resource="Start: 2026-07-01\nTarget: 2026-07-06";
  assert.match(metricMarkup([now],6,1,resource,now),/2 more today/);
  assert.match(metricMarkup([now,now,now],6,3,resource,now),/Daily goal reached/);
  assert.match(metricMarkup([now],1,1,resource,now),/Goal complete/);
  assert.match(metricMarkup([],1,0,"Target: 2026-07-01",now),/Target passed/);
});

test("Only first-party PDF additions get university reader slots at the end",()=>{
  const cs=collection("index");
  let count=0;
  for(const id of cs.ids){
    const data=JSON.parse(fs.readFileSync(new URL("india/"+id.slice(-2)+".json",site)));
    const current=data[id],groups=collection(id);
    const allowed=new Set(groups.filter(g=>g.scope==="University"&&g.kind==="syllabus").flatMap(g=>g.items.map(x=>x[1])));
    if(!allowed.size){assert.equal(current?.extraStart,undefined);continue;}
    const original=JSON.parse(fs.readFileSync(new URL("../web/india/"+id.slice(-2)+".json",site)))[id];
    assert.deepEqual(current.syllabus.slice(0,current.extraStart),original?.syllabus||[]);
    for(let i=current.extraStart;i<current.syllabus.length;i++){
      const url=current.syllabus[i][1];
      assert.ok(allowed.has(url));assert.equal(syllabusURL(data,id,i),new URL(url).href);count++;
    }
  }
  assert.ok(count>600);
});

test("Paper dates and optional general study plans remain separate from campus data",async()=>{
  const {paperYear}=await import("../_site/library.js");
  const {generalCoursePrompt}=await import("../_site/semester.js");
  assert.equal(paperYear({title:"BA · Sem 1 · 2019 scheme · Aug 2024",group:{scope:"Independent"}}),2024);
  assert.equal(paperYear({title:"MA History"}),0);
  const text=generalCoursePrompt({course:"BA Philosophy",semester:4,minutes:45,university:"Private name"});
  assert.match(text,/Do not invent official/);
  assert.match(text,/BA Philosophy; semester 4/);
  assert.doesNotMatch(text,/Private name/);
});
