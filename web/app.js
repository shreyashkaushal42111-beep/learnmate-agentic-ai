import {mountTimer} from "./focus.js";
import {weekProgress,lessons,title,complete,review,revise,adjustment,answer,dateKey} from "./study.js";
import {planPDF} from "./pdf.js";
import {accounts} from "./account.js";
import {changes, readPlan} from "./sync.js";

const $=s=>document.querySelector(s);
const app=$("#app"), dialog=$("#library"), key="learnmate.study.v1";
const safe=value=>String(value??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
const cap=s=>s[0].toUpperCase()+s.slice(1);
const options=(values,value)=>values.map(x=>'<option value="'+safe(x)+'" '+(x===value?"selected":"")+'>'+safe(cap(x))+'</option>').join("");
const button=(event,label,cls="",attrs="")=>'<button type="button" data-act="'+event+'" class="'+cls+'" '+attrs+'>'+safe(label)+'</button>';
const labels={practice:"More hands-on projects",simpler:"Simpler steps",challenge:"A harder challenge"};
const pages=["Today","Plan","Review","Coach"];
let stopTimer, catalog, plan, rows, view="Today", focus, revealed=false, undo, messages=[], pending="", feedback="";
let store={plans:[],active:null},account;
const draft={subject:"",level:"beginner",minutes:30,project:"",name:"",answers:[]};

function storageWarning() {
  $("#storage").textContent="Storage unavailable. Download a PDF before leaving this page.";
}
function save(delay=false) {
  if(account?.signedIn()){
    account.save(plan,delay);
    return;
  }
  try { localStorage.setItem(key,JSON.stringify(store)); }
  catch { storageWarning(); }
}
function open(id) {
  plan=store.plans.find(p=>p.id===id);
  rows=plan?lessons(catalog,plan):[];
  focus=null; messages=[]; pending=""; feedback=""; undo=null;
  store.active=plan?.id??null;
  view="Today"; revealed=false;
  $("#plans").hidden=!store.plans.length;
  if(dialog.open) dialog.close();
  draw();
}

function setup() {
  const d=draft, subject=catalog.subjects[d.subject];
  const assess=d.level==="assess";
  const level=assess?subject.scores[d.answers.join("")]:d.level;
  const paths=subject.paths[level];
  if(paths&&!Object.hasOwn(paths,d.project)) d.project=Object.keys(paths)[0];
  const weeks=paths?.[d.project], first=weeks&&title(weeks[0].topics[0]);
  const step=d.answers.length;
  app.innerHTML=`<div class="intro"><h1>What do you want to learn?</h1>
    <p>Pick a project and a session length. Start your first lesson today.</p></div>
    <div class="grid setup"><form class="card stack" id="start">
      <label>Subject<select id="subject">${options(Object.keys(catalog.subjects),d.subject)}</select></label>
      <label>Starting level<select id="level">${options(Object.keys(subject.paths),d.level)}
      <option value="assess" ${assess?"selected":""}>Help me choose</option></select></label>
      ${assess&&!level?`<section class="tint"><small>Question ${step+1} of 3</small><strong>${safe(subject.questions[step])}</strong></section>
         <div class="choices">${["Not yet","With help","On my own"].map((t,i)=>button("assess",t,"",'data-i="'+i+'"')).join("")}</div>
         ${step?button("back","Previous question","plain"):""}`:""}
      ${level?`${assess?'<div class="between"><strong>Suggested level · '+cap(level)+'</strong>'+button("reset","Try again","plain")+'</div>':""}
        <label>Project goal<select id="project">${options(Object.keys(paths),d.project)}</select></label>
        <fieldset><legend>Time per session</legend><div class="choices">${Object.keys(catalog.times).map(n=>button("time",n+" min","",'data-i="'+n+'" aria-pressed="'+(Number(n)===d.minutes)+'"')).join("")}</div></fieldset>
        <label>Name or nickname <span>(optional)</span><input id="name" maxlength="50" autocomplete="off" placeholder="For your saved plan" value="${safe(d.name)}"></label>
        <button class="primary" type="submit">Create my plan <span aria-hidden="true">→</span></button>`:""}
    </form><aside class="preview"><img alt="" src="./book.svg">
    ${weeks?`<small>Your first session</small><h2>${safe(first)}</h2><p>${safe(catalog.lessons[first].practice)}</p>
      <div class="pills"><span>${d.minutes} min</span><span>${weeks.flatMap(w=>w.topics).length} topics</span></div>
      <hr><small>8-week project</small><h3>${safe(d.project)}</h3>`:
      '<small>Find your starting point</small><h2>'+safe(d.subject)+'</h2><p>Answer three questions. Your answers help select the first lesson and project options.</p>'}
    </aside></div>`;
  $("#subject").onchange=e=>{d.subject=e.target.value;d.answers=[];setup();$("#subject").focus()};
  $("#level").onchange=e=>{d.level=e.target.value;d.answers=[];setup();$("#level").focus()};
  if(!level) return;
  $("#project").onchange=e=>{d.project=e.target.value;setup();$("#project").focus()};
  $("#name").oninput=e=>{d.name=e.target.value};
  $("#start").onsubmit=e=>{
    e.preventDefault();
    const id=crypto.randomUUID();
    store.plans.unshift({id,subject:d.subject,level,project:d.project,minutes:d.minutes,
      name:$("#name").value.trim()||"Learner",done:{},notes:{},tasks:{},history:[]});
    open(id);save();
  };
}

const remaining=()=>rows.find(r=>!plan.done[r.id]);
const active=()=>rows.find(r=>r.id===focus)||remaining()||rows.at(-1);
const scheduled=()=>rows.filter(r=>plan.done[r.id]?.due).sort((a,b)=>plan.done[a.id].due.localeCompare(plan.done[b.id].due));
const due=()=>scheduled().filter(r=>plan.done[r.id].due<=dateKey());
const studyBtn=row=>button("study","Study","minor",'data-i="'+rows.indexOf(row)+'" aria-label="Study '+safe(row.name)+'"');

function recall(row,reviewing=false) {
  return `<div class="recall"><small>Recall</small><h3>${safe(row.question)}</h3></div>
    ${revealed?`<div class="answer"><small>Compare your answer</small>${safe(row.answer)}</div>
      ${reviewing?'<div class="choices">'+button("again","Again tomorrow")+button("knew","I remembered","primary")+'</div>':""}`
      :button("reveal","Show answer","fit")}`;
}

function dashboard(){
  const weeks=weekProgress(rows,plan.done);
  const current=remaining()?.week || weeks.at(-1).week;
  const count=weeks.reduce((n,w)=>n+w.finished,0);
  const percent=Math.floor(count*100/rows.length);
  const part=count===rows.length?"Course complete":"Week "+current+" of "+weeks.length;
  return `<section class="banner"><div>
    <small>${safe(cap(plan.level))} <i>·</i> ${part}</small>
    <h1>${safe(plan.subject)}</h1>
    <div class="summary"><span>${count} of ${rows.length} topics</span><b>${percent}%</b></div>
    <progress aria-label="Topics complete" value="${count}" max="${rows.length}"></progress>
    </div></section>`;
}

function weekly(){
  const weeks=weekProgress(rows,plan.done);
  return `<section class="card week-chart">
    <div class="between"><h3>Weekly progress</h3><span>Topics done</span></div>
    <div class="week-bars">${weeks.map(({week,finished,total})=>`<button type="button"
      data-act="week" data-i="${week}" aria-label="Week ${week}, ${finished} of ${total} topics. Open in plan"
      class="week-col${week===remaining()?.week?" current":""}">
      <span>${finished}/${total}</span>
      <progress value="${finished}" max="${total}" aria-hidden="true"></progress>
      <b>W${week}</b></button>`).join("")}</div></section>`;
}

function today() {
  const row=active(), card=plan.done[row.id], reviews=due().length, [learn,practice,check]=catalog.times[plan.minutes];
  const finished=!remaining()&&!focus;
  return `<div class="study-layout">${finished?"":'<div id="clock"></div>'}<div class="stack lesson">
    ${undo?button("undo","↶ Undo completion · "+undo.name,"plain fit"):""}
    ${finished?`<section class="card stack"><small>All topics complete</small><h2>Bring your project together</h2>
      <div class="tint">${safe(plan.project)}</div>Show the result, explain one choice you made and share what you would change next.
      ${button("reviews","Review my work","primary")}</section>`:
    `<section class="card stack lesson-main"><div><small>Week ${row.week} · Learn for ${learn} min</small><h2>${safe(row.name)}</h2>
      <p>${safe(row.intro)}</p></div>
      <div class="tint"><small>Practice · ${practice} min</small>${safe(row.practice)}</div>
      ${recall(row)}<p class="muted">Take ${check} min to explain the answer in your own words.</p>
      ${card?button("next","Back to my next topic"):button("finish","✓ Finish topic","primary")}</section>
      <details class="card"><summary>My notes</summary><textarea id="note" maxlength="4000" aria-label="Lesson notes" placeholder="Write an example or a question…">${safe(plan.notes[row.id])}</textarea>
      <p class="muted">${account?.signedIn()?"Notes sync with your account.":"Notes save automatically in this browser."}</p></details>`}
    </div><aside class="stack side">
      ${reviews?button("reviews",reviews===1?"Review 1 topic due today":"Review "+reviews+" topics due today","review-link"):""}
      ${weekly()}
      <section class="card stack project"><div><small>Project milestone</small><h3>${safe(plan.project)}</h3></div>
      <div><small>Week ${row.week}</small>${safe(plan.tasks[row.week]||row.task)}</div>
      ${button("coach","Ask the coach")}
      <div class="recall"><small>Further reading</small>${catalog.subjects[plan.subject].guides.map(([name,url])=>'<a target="_blank" rel="noopener noreferrer" href="'+safe(url)+'">'+safe(name)+' ↗</a>').join(" &nbsp; · &nbsp; ")}</div>
    </section></aside></div>`;
}

function planView(){
  return `<section class="stack"><div class="between"><div><small>Project</small><h2>${safe(plan.project)}</h2></div>
    ${button("pdf","Download plan as PDF","primary")}</div>
    ${plan.desktop?'<p class="muted">'+safe(plan.desktop.title)+' · '+plan.desktop.weeks.length+' weeks</p>':""}
    <div class="between"><input type="search" id="search" placeholder="Search topics and activities" aria-label="Find a topic">
    <label class="time">Session length<select id="minutes">${Object.keys(catalog.times).map(n=>'<option value="'+n+'" '+(Number(n)===plan.minutes?'selected':'')+'>'+n+' min</option>').join("")}</select></label></div>
    ${[...new Set(rows.map(r=>r.week))].map(week=>{
      const list=rows.filter(r=>r.week===week);
      const saved=plan.desktop?.weeks[week-1];
      return `<details class="card week" ${active().week===week?"open":""}><summary>Week ${week} · ${safe(saved?.theme || list[0].name)} (${list.filter(r=>plan.done[r.id]).length}/${list.length})</summary>
        ${saved?.estimated_hours?'<small>'+saved.estimated_hours+' hours planned</small>':""}
        <p>${safe(plan.tasks[week]||list[0].task)}</p>
        ${list.map(row=>`<div class="line"><label><input type="checkbox" data-i="${rows.indexOf(row)}" ${plan.done[row.id]?"checked":""}>${safe(row.topic)}</label>${studyBtn(row)}</div>`).join("")}</details>`;
    }).join("")}<p id="empty" hidden>No matching weeks. Try a shorter topic name.</p>
    </section>`;
}

function planNotes(){
  const d=plan.desktop;
  if(!d || !(d.resources || d.revision || d.feedback.length))return "";
  const section=(heading,text)=>text?'<p class="note"><strong>'+safe(heading)+'</strong><br>'+safe(text)+'</p>':"";
  return '<details class="card"><summary>Plan notes and feedback</summary>'+
    section("Resources",d.resources)+section("Revision",d.revision)+
    d.feedback.map(f=>section("Feedback"+(f.date?" · "+f.date.slice(0,10):""),f.text)).join("")+'</details>';
}

function reviewView(){
  const queue=due(), upcoming=scheduled()[0], noted=rows.filter(r=>plan.notes[r.id]?.trim());
  return `<div class="stack"><section class="card stack">
    ${queue.length?`<div><small>${queue.length} due · Week ${queue[0].week}</small><h2>${safe(queue[0].name)}</h2></div>
     ${recall(queue[0],true)}<p class="muted">Remembered cards return in 3 days, then 7 days. A missed card returns tomorrow.</p>${studyBtn(queue[0])}`:
    `<h2>No reviews due today</h2>
      <p>${upcoming?"Next review · "+safe(upcoming.name)+" · "+safe(plan.done[upcoming.id].due):"Finish a topic to schedule its first review for tomorrow."}</p>${button("next","Back to study","primary fit")}`}
    </section><h3>Your notebook</h3>${planNotes()}
    ${noted.length?'<input type="search" id="find-note" placeholder="Search notes or topics" aria-label="Search notes">':""}
    ${noted.length?noted.map(r=>`<details class="card saved-note"><summary>Week ${r.week} · ${safe(r.name)}</summary><p class="note">${safe(plan.notes[r.id])}</p>${studyBtn(r)}</details>`).join(""):'<p>Save notes under a lesson to find them here.</p>'}<p id="no-notes" hidden>No notes match your search.</p></div>`;
}

function coachView(){
  const row=active();
  return `<section class="card stack"><div><small>Week ${row.week} · ${safe(row.name)}</small><h2>Study coach</h2>
    <p>Ask about your lessons, practice tasks or progress. Answers come from your saved plan.</p></div>
    <div class="messages" role="log">${messages.map(([who,text])=>'<div class="'+who+'">'+safe(text)+'</div>').join("")||"Ask a question or choose a prompt below."}</div>
    <div class="prompts">${["Explain this topic","Give me practice","What should I study next?"].map(s=>button("prompt",s,"minor")).join("")}</div>
    <form id="ask" class="line"><input aria-label="Study question" required maxlength="1800" placeholder="Ask about your plan…" autocomplete="off"><button class="primary">Ask</button></form>
    ${pending?'<div class="tint stack"><strong>Apply to unfinished weeks? '+labels[pending]+'</strong><div class="choices">'+button("apply","Update tasks","primary")+button("cancel","Keep current plan")+'</div></div>':""}</section>
    <details class="card adjust"><summary>Adjust my plan</summary>
      <p>Only unfinished weeks change. Completed topics and notes stay saved.</p>
      <div class="line"><select id="mode" aria-label="Adjust practice">${Object.entries(labels).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join("")}</select>
      ${button("adjust","Apply","primary")}</div>
      ${plan.history.map(h=>'<p class="muted">'+safe(h.date)+' · '+safe(labels[h.mode])+' · '+h.count+' weeks</p>').join("")}</details>`;
}

function draw(){
  stopTimer?.();stopTimer=null;
  if (!plan) {setup();return;}
  app.innerHTML=`${dashboard()}
    <nav aria-label="Workspace" class="choices">${pages.map(p=>button("tab",p,"",'aria-pressed="'+(p===view)+'"')).join("")}</nav>
    ${feedback?'<p role="status" class="tint">'+safe(feedback)+'</p>':""}
    ${({Today:today,Plan:planView,Review:reviewView,Coach:coachView})[view]()}`;
  feedback="";
  if($("#clock"))stopTimer=mountTimer($("#clock"),plan.id,plan.minutes);
  if($("#note")) $("#note").oninput=e=>{plan.notes[active().id]=e.target.value;save(true)};
  if($("#minutes")) $("#minutes").onchange=e=>{plan.minutes=Number(e.target.value);save();draw()};
  if($("#search")) $("#search").oninput=e=>{
    const query=e.target.value.trim().toLowerCase();
    let results=0;
    for(const week of document.querySelectorAll(".week")){
      week.hidden=!week.textContent.toLowerCase().includes(query);
      if(!week.hidden) {results++;week.open=!!query||week.querySelector("summary").textContent.startsWith("Week "+active().week+" ");}
    }
    $("#empty").hidden=!!results;
  };
  if($("#find-note")) $("#find-note").oninput=e=>{
    const query=e.target.value.trim().toLowerCase();
    let matches=0;
    for(const detail of app.querySelectorAll(".saved-note")){
      detail.hidden=!detail.textContent.toLowerCase().includes(query);
      if(!detail.hidden)matches++;
      detail.open=!!query && !detail.hidden;
    }
    $("#no-notes").hidden=matches>0;
  };
  if($("#ask")){
    $("#ask").onsubmit=e=>{e.preventDefault();ask($("#ask input").value)};
    $(".messages").scrollTop=$(".messages").scrollHeight;
  }
}

function ask(value){
  const q=value.trim();
  if(!q) return;
  messages.push(["user",q]);
  pending=adjustment(q);
  if(!pending) messages.push(["reply",answer(plan,rows,active(),q)]);
  draw(); $("#ask input").focus();
}

$("#plans").onclick=()=>{
  const query=$("#find-plan")?.value||"";
  const searching=document.activeElement?.id==="find-plan";
  dialog.innerHTML=`<div class="stack"><div class="between"><h2 id="library-title">My plans</h2>${button("close","Close","minor")}</div>
    ${button("new","Create another plan","primary")}
    <input type="search" id="find-plan" placeholder="Search plans by subject, project or name" aria-label="Search plans" value="${safe(query)}">
    <div class="plan-list">${store.plans.map(item=>{
      const total=lessons(catalog,item).length;
      const count=Object.keys(item.done).length;
      return `<button type="button" class="saved" data-act="open" data-id="${safe(item.id)}"
        ${item.id===plan?.id?'aria-current="true"':""}>
        <span class="between"><strong>${safe(item.subject)}</strong><span>${count}/${total} topics</span></span>
        <span>${safe(item.project)}</span>
        <span class="muted">${safe(item.name)} · ${safe(cap(item.level))} · ${item.minutes} min</span>
        <progress value="${count}" max="${total}" aria-label="Course progress"></progress>
      </button>`;
    }).join("")}</div>
    <p id="no-plans" hidden>No plans match your search.</p></div>`;
  const input=$("#find-plan");
  input.oninput=()=>{
    let found=0;
    for(const row of dialog.querySelectorAll(".saved")){
      row.hidden=!row.textContent.toLowerCase().includes(input.value.toLowerCase().trim());
      if(!row.hidden)found++;
    }
    $("#no-plans").hidden=found>0;
  };
  input.oninput();
  if(!dialog.open)dialog.showModal();
  if(searching)input.focus();
};
dialog.addEventListener("close",()=>{if(!dialog.open)dialog.replaceChildren()});

app.addEventListener("change",e=>{
  if(!e.target.matches('input[type="checkbox"]')) return;
  const row=rows[e.target.dataset.i];
  complete(plan,row.id,e.target.checked);
  focus=null;
  save();
  const detail=e.target.closest("details");
  const summary=detail.querySelector("summary");
  summary.textContent=summary.textContent.replace(/\(\d+\//,"("+detail.querySelectorAll("input:checked").length+"/");
  $(".banner").outerHTML=dashboard();
});

document.addEventListener("click",e=>{
  const b=e.target.closest("[data-act]");
  if(!b)return;
  const action=b.dataset.act, i=Number(b.dataset.i);
  if(action==="close"){dialog.close();return;}
  if(action==="open"||action==="new"){open(action==="open"?b.dataset.id:null);save();window.scrollTo(0,0);return;}
  if(!plan){
    if(action==="time")draft.minutes=i;
    if(action==="assess")draft.answers.push(i);
    if(action==="back")draft.answers.pop();
    if(action==="reset")draft.answers=[];
    setup();
    if(action==="time")document.querySelectorAll("[data-act=time]")[Object.keys(catalog.times).indexOf(String(i))]?.focus();
    return;
  }
  if(action==="week"){
    view="Plan";revealed=false;draw();
    const week=app.querySelectorAll(".week")[i-1];
    if(week){
      for(const other of app.querySelectorAll(".week"))other.open=other===week;
      week.querySelector("summary").focus({preventScroll:true});
      week.scrollIntoView({block:"center"});
    }
    return;
  }
  if(action==="prompt"){ask(b.textContent);return;}
  if(action==="pdf"){
    const url=URL.createObjectURL(new Blob([planPDF(plan,rows)],{type:"application/pdf"}));
    const link=document.createElement("a");
    link.href=url; link.download="LearnMate-study-plan.pdf";link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    return;
  }
  if(action==="reveal"){revealed=true;draw();return;}
  if(action==="tab")view=b.textContent;
  if(action==="coach")view="Coach";
  if(action==="reviews")view="Review";
  if(action==="finish"){undo=active();complete(plan,undo.id,true);focus=null;}
  else if(action==="undo"&&undo){complete(plan,undo.id,false);focus=undo.id;undo=null;}
  else undo=null;
  if(action==="study"||action==="next"){focus=rows[i]?.id||null;view="Today";}
  if(action==="again"||action==="knew"){
    const row=due()[0];
    if(row)review(plan.done[row.id],action==="knew",catalog.intervals);
  }
  if(action==="apply"||action==="adjust"){
    const n=revise(catalog,plan,rows,action==="apply"?pending:$("#mode").value);
    feedback=n?"Updated project tasks for "+n+" unfinished weeks.":"You have completed every week.";
    pending="";
  }
  if(action==="cancel")pending="";
  revealed=false;
  save();draw();
  if(["study","next","finish","undo","coach","reviews"].includes(action))window.scrollTo(0,0);
});

function guest(){
  try {
    const previous=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(previous?.plans))return {
      plans:previous.plans.map(p=>readPlan(catalog,p)).filter(Boolean),
      active:previous.active
    };
  } catch {storageWarning();}
  return {plans:[],active:null};
}

function resetWorkspace(signedIn){
  dialog.close();
  dialog.replaceChildren();
  Object.assign(draft,{subject:Object.keys(catalog.subjects)[0],level:"beginner",minutes:30,project:"",name:"",answers:[]});
  store=signedIn?{plans:[],active:null}:guest();
  if(!signedIn){open(store.active);return;}
  stopTimer?.();stopTimer=null;
  plan=null;rows=[];messages=[];undo=null;focus=null;pending="";feedback="";
  $("#plans").hidden=true;
  app.innerHTML="<h1>Your study space</h1><p>Waiting for your account data…</p>";
}

function displayPlans(items,first){
  const hadPlans=store.plans.length>0;
  store.plans=items;
  $("#plans").hidden=!items.length;
  if(first || (!hadPlans && items.length) || (plan && !items.some(p=>p.id===plan.id))){
    open(items[0]?.id);
    return;
  }
  if(dialog.open)$("#plans").click();
  if(!plan)return;
  const previous=plan;
  const editing=$("#note") && $("#note").closest("details").open;
  const oldTopic=active().id;
  plan=items.find(p=>p.id===previous.id);
  if(!changes(previous,plan).length)return;
  // Keep a learner on the same lesson while a second device marks it complete.
  if(editing)focus=oldTopic;
  const input=document.activeElement;
  const caret=input.selectionStart;
  const question=$("#ask input")?.value;
  const filter=$("#search")?.value;
  const noteFilter=$("#find-note")?.value;
  revealed=false;undo=null;
  draw();
  if(editing && $("#note"))$("#note").closest("details").open=true;
  if(question && $("#ask input"))$("#ask input").value=question;
  if(filter && $("#search")){$("#search").value=filter;$("#search").dispatchEvent(new Event("input"));}
  if(noteFilter && $("#find-note")){$("#find-note").value=noteFilter;$("#find-note").dispatchEvent(new Event("input"));}
  if(caret!=null && !input.isConnected){
    const replacement=$("#note") || $("#ask input") || $("#search") || $("#find-note");
    replacement?.focus({preventScroll:true});
    replacement?.setSelectionRange(caret,caret);
  }
}

async function start(){
  const response=await fetch("./catalog.json");
  if(!response.ok)throw new Error("Could not load the study library.");
  catalog=await response.json();
  resetWorkspace(false);
  account=accounts({catalog,guest,reset:resetWorkspace,display:displayPlans,escape:safe});
}
start().catch(()=>{app.innerHTML='<h1>Could not load lessons</h1><p>Please check your connection and <a href="./">try again</a>.</p>'});
