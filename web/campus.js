import {online,dictation,friendlyError,streamAnswer} from "./online.js";
import {mountSemester,showSavedSemester,semesterDraft,semesterPrompt} from "./semester.js";

const esc=v=>String(v??"").replace(/[&<>"']/g,k=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[k]));
const cut=(s,n)=>typeof s==="string"?s.trim().slice(0,n):"";
const oneLine=(s,n)=>cut(s,n).replace(/\s+/g," ");
const textInput=(name,label,value="",max=100)=>'<label>'+esc(label)+'<input name="'+name+'" maxlength="'+max+'" value="'+esc(value)+'"></label>';
const action=(name,label,active=false)=>'<button type="button" data-do="'+name+'" class="'+(active?"main-act":"")+'">'+esc(label)+'</button>';
const levels=["beginner","intermediate","advanced"];
const policy="Cloudflare processes text you submit for AI help and clips you choose to transcribe. Leave out personal or patient details.";
const errMsg=e=>e.message.startsWith("Please ")||e.message.startsWith("Use ")?e.message:friendlyError(e);

export function readOutline(raw){
  const lines=raw.split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
  if(lines.length===0||lines.length>140)throw Error("Please use 1–140 lines, one topic per line.");
  if(lines.some(t=>t.length>990||/^https?:\/\/\S+$/i.test(t)))throw Error("Please paste the actual topic list, up to 990 characters per line. A link alone does not contain a syllabus.");
  return lines.map((line,i)=>{
    const known=/^(?:[-*]\s*)?\[[xX]\]\s*/.test(line);
    const topic=line.replace(/^(?:[-*]\s*)?\[[xX ]\]\s*/,"").trim()||line;
    return {topic,known,week:Math.floor(i*Math.min(lines.length,8)/lines.length)+1,task:"Explain "+topic.split(":")[0].slice(0,110)+" from memory, then work through an example and check it against your source."};
  });
}

export function roadmapRequest(rows,subject,context,minutes){
  // Ask for one exercise per existing week. Extra review exercises for short
  // outlines never add, remove, or reorder the learner's topics.
  const groups=Array.from({length:rows.at(-1).week},()=>[]);
  for(const row of rows)groups[row.week-1].push({title:row.topic+(row.known?" (already studied)":""),code:""});
  while(groups.length<4)groups.push([{title:"Consolidate previous topics with a short revision exercise"}]);
  const info={university:"My own roadmap",course:subject,context,minutes};
  const text=semesterPrompt(info,groups);
  if(text.length>5200)throw Error("Please use shorter titles for AI practice or preview your roadmap as it is.");
  return {info,groups,text};
}

export function enhancedOutline(rows,request,response){
  const revised=semesterDraft(request.info,request.groups,response);
  if(!revised.ai)throw Error("Please retry AI practice or preview the original roadmap.");
  return rows.map((r,i)=>({...r,task:revised.rows[i].task}));
}

export function planDraft(result){
  if(!Array.isArray(result.weeks)||!result.weeks.length||result.weeks.length>8)throw Error("Please retry with a clearer goal or paste your own roadmap.");
  return result.weeks.map((w,i)=>{
    const title=oneLine(w.title,155),task=cut(w.task,800),intro=cut(w.explain,760);
    if(!title||!task)throw Error("Please retry with a clearer goal or paste your own roadmap.");
    return {topic:title.replaceAll(":"," –")+(intro?": "+intro:""),week:i+1,task,known:false};
  });
}

export function buildCustom(d,id){
  const subject=oneLine(d.subject,80),project=oneLine(d.goal,500);
  if(!subject||!project)throw Error("Please enter your subject and goal.");
  if(d.start&&d.target&&d.start>d.target)throw Error("Please choose a deadline after your start date.");
  if(!d.rows?.length||d.rows.length>140)throw Error("Please check your topics.");
  const weeks=[],done={};
  for(const row of d.rows){
    const topic=cut(row.topic,1000);
    if(!topic)throw Error("Please fill in every topic.");
    if(row.week===weeks.length+1&&row.week<=8){
      weeks.push({week:row.week,theme:topic.split(":")[0].slice(0,135),topics:[],
        hands_on_task:cut(row.task,1500),estimated_hours:null});
    }
    const w=weeks.at(-1);
    if(!w||w.week!==row.week||w.topics.includes(topic))throw Error("Please check for duplicates in the same week.");
    w.topics.push(topic);
    if(row.known)done[w.week+":"+w.topics.length]={stage:0,due:null};
  }
  const level=levels.includes(d.level)?d.level:"beginner";
  const resources=[d.university&&"University: "+oneLine(d.university,120),
    d.start&&"Start: "+d.start,d.target&&"Target: "+d.target,d.source&&"Source: "+oneLine(d.source,350),
    cut(d.background,4100),cut(d.advice,750)].filter(Boolean).join("\n");
  return {id,name:"Learner",subject,project,minutes:[15,30,45,60].includes(d.minutes)?d.minutes:30,level,done,notes:{},tasks:{},history:[],
    desktop:{title:subject+" · Personal roadmap",resources,revision:"",profileLevel:level,savedAt:new Date().toISOString(),feedback:[],weeks}};
}

export function asDay(date){
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}

export function paceData(times,total,completed,now=new Date()){
  const days=new Map();
  for(const stamp of times){
    if(!stamp)continue;
    const d=new Date(stamp);
    if(!Number.isFinite(d.valueOf()))continue;
    const key=asDay(d);
    days.set(key,(days.get(key)||0)+1);
  }
  const day=n=>asDay(new Date(now.getFullYear(),now.getMonth(),now.getDate()-n));
  const recent=Array.from({length:28},(_,i)=>({date:day(27-i),count:days.get(day(27-i))||0}));
  let streak=0,best=0,run=0,last;
  for(const key of [...days.keys()].filter(k=>k<=day(0)).sort()){
    const stamp=Date.parse(key);
    run=last===stamp-86400000?run+1:1;
    last=stamp;best=Math.max(best,run);
    if(key===day(0)||key===day(1))streak=run;
  }
  return {recent,streak,best,remaining:total-completed,score:total?Math.floor(100*completed/total):0};
}

export function metricMarkup(times,total,count,resources="",now=new Date()){
  const {recent,streak,best,remaining}=paceData(times,total,count,now);
  const target=resources.match(/^Target: (\d{4}-\d\d-\d\d)$/m)?.[1];
  const start=resources.match(/^Start: (\d{4}-\d\d-\d\d)$/m)?.[1];
  const today=asDay(now),days=Math.round((Date.parse(target)-Date.parse(start>today?start:today))/86400000)+1;
  const completedToday=recent.at(-1).count;
  const daysActive=recent.filter(x=>x.count).length,topics=recent.reduce((n,x)=>n+x.count,0);
  const before=start>today;
  const daily=days>0?Math.ceil((remaining+completedToday)/days):0;
  const achieved=daily>0&&completedToday>=daily;
  const goal=!remaining?"Goal complete":before?"Starts "+start:days>0?
    achieved?"Daily goal reached":(daily-completedToday)+" more today":target&&days<=0?"Target passed":remaining+" left";
  const detail=!remaining?"All "+total+" topics complete":before?remaining+" topics planned":days>0?
    completedToday+" of "+daily+" today · by "+target:completedToday+" completed today";
  return `<div class="lm-metrics">
    <div><small>Study pace</small><strong>${esc(goal)}</strong><span>${esc(detail)}</span></div>
    <div><small>Study streak</small><strong>${streak} ${streak===1?"day":"days"}</strong><span>Personal best · ${best}</span></div>
    <div><small>Last 28 days</small><div class="heat">${recent.map(x=>`<i title="${x.date} · ${x.count} topics completed" aria-label="${x.date}, ${x.count} completions" data-n="${Math.min(3,x.count)}"></i>`).join("")}</div><span>${daysActive} active ${daysActive===1?"day":"days"} · ${topics} ${topics===1?"topic":"topics"}</span></div>
  </div>`;
}

export function mountPlanner(root,created,directory){
  let controller,draft=[],stage=0,activeVoice=[],background="",advice="",mode="degree";
  const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
  root.innerHTML=`<section class="campus intake">
    <div class="welcome-grid">
    <div class="story">
      <div class="eyeline">Study planner</div>
      <h1>What are you studying?</h1>
      <div class="modes">${action("degree","University plan",true)}${action("goal","Talk it through")}${action("own","Use my roadmap")}</div>
      <p class="mode-intro"></p>
      <div class="semester-slot"></div>
      <label class="story-label"><b>What would you like help with?</b>
        <textarea name="story" maxlength="3000" rows="5" placeholder="I’m in my second year of BSc. I know averages, but standard deviation is confusing. I have four weeks to prepare…"></textarea>
      </label>
      <div class="speech"></div>
      <div class="import-box" hidden><label>Paste your plan or syllabus, one topic per line
        <textarea name="outline" rows="6" maxlength="60000" placeholder="Cell structure&#10;Cell division&#10;Genetics"></textarea></label>
        <label>Or open a text file<input type="file" accept=".txt,.md,text/plain,text/markdown"></label>
        <p>Mark known topics with [x] or in the preview. Add AI practice sends your list and background to Cloudflare. The original order stays the same.</p></div>
      <div class="follow-up"></div>
      <div class="lineup">${action("guide","Find my starting point",true)}${action("make","Build plan now")}${action("import","Preview my roadmap",true)}${action("enhance","Add AI practice")}</div>
      <div role="status" class="message"></div>
      <div class="privacy">${policy}</div>
    </div>
    <aside><svg class="desk-scene" viewBox="0 0 380 138" aria-hidden="true" focusable="false" fill="none">
        <rect width="380" height="138" rx="20" fill="#dfeeea"/>
        <circle cx="193" cy="81" r="68" fill="#ffedc9"/>
        <path d="M3 113Q76 73 137 97T269 93Q328 52 377 79V115Q377 135 356 135H25Q3 135 3 113" fill="#bfdcd0"/>
        <ellipse cx="189" cy="120" rx="145" ry="8" fill="#a0c5bb"/>
        <g stroke="#286154" stroke-width="3" stroke-linecap="round"><path d="M73 98Q80 66 64 36M74 92Q66 76 43 69M73 93Q74 68 103 58"/></g>
        <path d="M70 55Q46 47 56 20Q79 30 70 55M64 80Q39 80 32 60Q55 57 64 80M81 76Q81 46 113 49Q107 72 81 76" fill="#438977"/>
        <path d="M51 90H96L89 120H59Z" fill="#d47f5f"/><rect x="47" y="85" width="53" height="9" rx="4" fill="#f6aa79"/>
        <path d="M235 96H308Q320 96 320 108T308 120H235Z" fill="#634e78"/>
        <path d="M236 101H305Q312 101 312 108T305 115H236Z" fill="#fef6e4"/>
        <path d="M231 74H304V96H231Q218 96 218 85T231 74" fill="#21695e"/>
        <path d="M302 79H234Q226 79 226 85T234 91H302Z" fill="#fff6e2"/>
        <path d="M283 85V101L277 97L271 101V85" fill="#ef9774"/>
        <path d="M245 36H284V65Q284 74 275 74H254Q245 74 245 65Z" fill="#f1ab65"/>
        <path d="M284 43Q308 40 296 57Q292 61 284 61" stroke="#e59b61" stroke-width="6"/>
        <path d="M261 29Q267 24 261 19M272 28Q278 22 272 14" stroke="white" stroke-width="3" stroke-linecap="round"/>
        <path d="M105 80L169 92H192L256 80L245 119H192Q181 126 170 119H115Z" fill="#205653"/>
        <path d="M106 77Q139 67 181 92Q214 68 255 77L242 113Q204 108 181 119Q148 107 118 113Z" fill="#edc796"/>
        <path d="M115 61Q153 61 181 86V116Q147 97 120 105Z" fill="#fffbef"/>
        <path d="M243 61Q205 61 181 86V116Q211 98 240 105Z" fill="#fdf1d8"/>
        <path d="M127 73Q151 73 170 87M128 82Q151 82 170 95M191 86Q210 73 232 72M191 94Q210 81 231 81" stroke="#c2b38e" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M178 45L188 49L218 14L209 7Z" fill="#e99767"/><path d="M178 45L175 58L188 49Z" fill="#2d605b"/>
        <path d="M208 9L217 16" stroke="#796595" stroke-width="5"/>
        <path d="M137 24L140 33L149 36L140 39L137 48L134 39L125 36L134 33ZM327 35L330 43L338 46L330 49L327 57L324 49L316 46L324 43Z" fill="#fff"/>
      </svg>
      <h2>Study schedule</h2>
      ${textInput("university","University or institution","",120)}
      ${textInput("source","Where you study now · book, channel or link","",350)}
      <div class="date-row"><label>Start or resume<input type="date" name="start" value="${asDay(new Date())}"></label>
      <label>Target date<input type="date" name="target"></label></div>
      <label>Study time per session<select name="minutes">${[15,30,45,60].map(n=>`<option value="${n}" ${n===30?"selected":""}>${n} minutes</option>`).join("")}</select></label>
      <div class="schedule-estimate" role="status"></div>
    </aside></div>
    <div class="preview-plan" hidden></div>
    <div class="finder"></div>
  </section>`;
  const input=n=>$('[name="'+n+'"]'),get=n=>input(n)?.value.trim()||"",act=n=>$('[data-do="'+n+'"]');
  const story=input("story"),outline=input("outline"),follow=$(".follow-up"),panel=$(".preview-plan"),msg=$(".message");
  const semester=mountSemester($(".semester-slot"),result=>{
    if(get("start")&&get("target")&&get("start")>get("target")){
      msg.textContent="Choose a target date on or after your start date.";input("target").focus();return;
    }
    draft=result.rows;background=result.background;
    preview(result);
  },()=>({minutes:get("minutes"),start:get("start"),target:get("target")}),directory,planDraft);
  function estimate(){
    const start=get("start")||asDay(new Date()),target=get("target");
    const output=$(".schedule-estimate");
    const days=target?Math.round((Date.parse(target)-Date.parse(start))/86400000)+1:0;
    const invalid=!!target&&(!Number.isFinite(days)||days<1);
    input("target").setAttribute("aria-invalid",String(invalid));
    output.classList.toggle("invalid",invalid);
    const mins=days*Number(get("minutes"));
    const duration=[Math.floor(mins/60)?Math.floor(mins/60)+"h":"",mins%60?mins%60+"m":""].filter(Boolean).join(" ");
    output.textContent=invalid?"Choose a target date on or after your start date.":target?
      days+" "+(days===1?"day":"days")+" · "+duration+" at one session per day":"Set an optional target date to see how much study time you have.";
  }
  estimate();
  for(const k of ["minutes","start","target"])input(k).onchange=()=>{estimate();semester.timeChanged();};
  activeVoice.push(dictation($(".speech"),story));
  resourceFinder($(".finder"),{});
  input("university").onchange=()=>resourceFinder($(".finder"),{university:get("university")});
  function busy(value){
    for(const node of all(".welcome-grid button:not(.voice-row button), .welcome-grid input, .welcome-grid textarea, .welcome-grid select")){
      if(!node.closest(".semester-slot"))node.disabled=value;
    }
    $(".speech").hidden=value;for(const el of all(".reply-voice"))el.hidden=value;
    msg.textContent=value?"Preparing your next step…":"";
  }
  function choose(key){
    mode=key;
    const own=key==="own",degree=key==="degree";
    for(const k of ["goal","own","degree"]){
      act(k).classList.toggle("main-act",key===k);
      act(k).setAttribute("aria-pressed",String(key===k));
    }
    for(const stop of activeVoice)stop();
    semester.toggle(degree);
    for(const node of [$(".story-label"),$(".speech"),$(".story>.lineup"),input("university").parentElement,input("source").parentElement,$(".finder")])node.hidden=degree;
    $(".mode-intro").textContent=degree?"Find your syllabus and past papers, then build a plan for your semester.":
      own?"Bring a syllabus or a roadmap you already follow.":"Tell me what you know and where you’re stuck.";
    $(".import-box").hidden=!own;
    $(".story-label b").textContent=own?"Your goal, current source or difficulty (optional)":"What would you like help with?";
    act("guide").hidden=own||stage===1;
    act("import").hidden=!own;
    act("enhance").hidden=!own;
    act("make").hidden=own;
    follow.hidden=own||degree;
    msg.textContent="";
    if(own)outline.focus();
  }
  for(const key of ["degree","goal","own"])act(key).onclick=()=>choose(key);
  choose(mode);
  $('.import-box input[type="file"]').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    if(file.size>60000){msg.textContent="Use a smaller text file, up to 60 KB.";return;}
    try{outline.value=await file.text();msg.textContent="Review your topics below.";}catch{msg.textContent="Please paste the topics instead.";}
  };
  function preview(result){
    advice=cut(result.advice,750);
    panel.innerHTML=`<div class="eyeline">Your draft · review before saving</div>
      <h2>Adjust your roadmap</h2><p>${esc(advice||"Your topics stay in the order you entered them.")}</p>
      <div class="edit-grid">${textInput("subject","Subject",cut(result.subject,80),80)}
      <label>Starting level<select name="level">${levels.map(l=>`<option ${result.level===l?"selected":""}>${l}</option>`).join("")}</select></label></div>
      ${textInput("goal","Goal",cut(result.goal,500),500)}
      <p>Check topics you already know. They count toward your goal without increasing your study streak.</p>
      ${draft.map((r,i)=>`<div class="draft-row"><label><input type="checkbox" class="prior" ${r.known?"checked":""}> Week ${r.week} · Already know</label>
      <textarea class="new-topic" aria-label="Topic ${i+1}" rows="${r.topic.length>120?3:2}" maxlength="1000">${esc(r.topic)}</textarea>
      ${draft[i-1]?.week!==r.week?`<label>Practice<input class="new-task" value="${esc(r.task)}" maxlength="1000"></label>`:""}</div>`).join("")}
      <div role="alert" class="problem"></div><div class="lineup">${action("edit","Back")}${action("save","Save my plan",true)}</div>`;
    $(".welcome-grid").hidden=true;panel.hidden=false;
    panel.scrollIntoView({block:"start"});
    act("edit").onclick=()=>{panel.hidden=true;$(".welcome-grid").hidden=false;};
    act("save").onclick=()=>{
      try{
        const rows=all(".draft-row").map((r,i)=>({week:draft[i].week,topic:r.querySelector(".new-topic").value,
          task:r.querySelector(".new-task")?.value||"",known:r.querySelector(".prior").checked}));
        const d=Object.fromEntries(["subject","goal","level","start","target","source","university"].map(k=>[k,get(k)]));
        if(mode==="degree"){d.source=result.source;d.university=result.university;}
        const plan=buildCustom({...d,rows,background,advice,minutes:Number(get("minutes"))},crypto.randomUUID());
        act("save").disabled=true;
        created(plan);
      }catch(e){$(".problem").textContent=errMsg(e);act("save").disabled=false;}
    };
  }
  async function prepare(kind){
    for(const stop of activeVoice)stop();
    const own=kind==="import"||kind==="enhance";
    if(!own&&!get("story")){
      msg.textContent="Please describe your course or goal first.";story.focus();return;
    }
    if(get("start")&&get("target")&&get("start")>get("target")){
      msg.textContent="Choose a target date on or after your start date.";return;
    }
    background=[get("story"),...(!own?all(".reply").map((r,i)=>r.value.trim()?all(".prompt")[i].textContent+" "+r.value.trim():""):[])].filter(Boolean).join("\n");
    const context=["University","Source","Start","Target","Minutes"].map(k=>get(k.toLowerCase())?k+": "+get(k.toLowerCase()):"").filter(Boolean).join("\n");
    const text=(context+"\n"+background).slice(0,5200);
    busy(true);
    controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),65000);
    let message="";
    try{
      if(own){
        draft=readOutline(outline.value);
        const subject=get("story").split(/[.।\n]/)[0]||draft[0].topic.split(":")[0];
        const details={subject,goal:get("story")||"Complete my roadmap and check each topic with practice."};
        if(kind==="enhance"){
          const req=roadmapRequest(draft,subject.slice(0,120),text,get("minutes"));
          const generated=await online("plan",{text:req.text},controller.signal);
          if(!root.isConnected)return;
          draft=enhancedOutline(draft,req,generated);
          details.advice=generated.advice;details.level=generated.level;
        }
        preview(details);
        return;
      }
      const result=await online(kind,{text},controller.signal);
      if(!root.isConnected)return;
      if(kind==="guide"){
        const list=result.questions||result.follow_up_questions||result.followUpQuestions||[];
        const qs=Array.isArray(list)?list.map(x=>cut(x?.question||x,380)).filter(Boolean):[];
        const diagnostic=cut(result.diagnostic_problem,520);
        if(diagnostic)qs.splice(2,qs.length,diagnostic);
        if(!qs.length)qs.push("What can you already do independently?","Show me a problem you couldn’t solve. Where did you get stuck?");
        stage=1;act("guide").hidden=true;act("make").textContent="Build my plan";act("make").classList.add("main-act");
        follow.innerHTML=`<h3>Let’s narrow it down</h3><p>${esc(cut(result.summary,550))}</p><p>Answer any of these or skip straight to your plan.</p>`+
          qs.slice(0,3).map(q=>`<label><span class="prompt">${esc(q)}</span><textarea class="reply" maxlength="520" rows="2"></textarea></label><div class="reply-voice"></div>`).join("");
        all(".reply-voice").forEach((el,i)=>activeVoice.push(dictation(el,all(".reply")[i])));
        follow.scrollIntoView({block:"nearest"});
      }else{
        draft=planDraft(result);preview(result);
      }
    }catch(e){message=errMsg(e);}
    finally{clearTimeout(timer);busy(false);msg.textContent=message;}
  }
  act("guide").onclick=()=>prepare("guide");
  act("make").onclick=()=>prepare("plan");
  act("import").onclick=()=>prepare("import");
  act("enhance").onclick=()=>prepare("enhance");
  return ()=>{semester.stop();controller?.abort();for(const stop of activeVoice)stop();};
}

const official=[
  [/^(du|delhi university|university of delhi)$/i,"du.ac.in",[["DU syllabus","https://www.du.ac.in/index.php?page=nep-ugcf-2022-syllabi"],["DU question bank","https://misc.exam.du.ac.in/qbank/"]]],
  [/ignou|indira gandhi national open/i,"ignou.ac.in",[["IGNOU papers","https://webservices.ignou.ac.in/Pre-Question/"],["Course books","https://egyankosh.ac.in/"]]],
  [/university of mumbai|mumbai university/i,"mu.ac.in",[["Mumbai syllabus archive","https://mu.ac.in/old/syllabus-of-nep-2020.html"],["Question papers","https://mu.ac.in/old/index48f4.html?p=70226"]]],
  [/anna university/i,"annauniv.edu",[["Academic courses","https://cac.annauniv.edu/"]]],
  [/^aktu$|abdul kalam technical/i,"aktu.ac.in",[]],
  [/^vtu$|visvesvaraya technological/i,"vtu.ac.in",[]],
  [/^bhu$|banaras hindu/i,"bhu.ac.in",[]],
  [/^jnu$|jawaharlal nehru university/i,"jnu.ac.in",[]],
  [/^sppu$|pune university|savitribai phule/i,"unipune.ac.in",[]],
  [/^ipu$|^ggsipu$|guru gobind singh indraprastha/i,"ipu.ac.in",[]]
];
const searchURL=q=>"https://www.google.com/search?q="+encodeURIComponent(q);
const youtubeURL=q=>"https://www.youtube.com/results?search_query="+encodeURIComponent(q);
const resourceLinks=items=>items.map(([name,url])=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(name)+' ↗</a>').join("");

export function officialDomain(value){
  try{
    const u=new URL(value);
    if(!/^https?:$/.test(u.protocol)||u.username||u.password||u.port||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname))return "";
    return u.hostname.replace(/^www\./i,"");
  }catch{return "";}
}

export function studyAlternatives(unit,course=""){
  const books=[
    [/anatom|physiolog|cardiac|neuron|respirat|शरीर|हृदय/i,"Anatomy and Physiology 2e","anatomy-and-physiology-2e"],
    [/probability|statistic|standard deviation|regression|variance|सांख्यिकी/i,"Introductory Statistics 2e","introductory-statistics-2e"],
    [/economics|inflation|demand|elasticity|अर्थशास्त्र/i,"Principles of Economics 3e","principles-economics-3e"],
    [/accounting|balance sheet|ledger|depreciation|journal entries/i,"Financial Accounting","principles-financial-accounting"],
    [/business management|principles of management|organizational behaviour/i,"Principles of Management","principles-management"],
    [/psycholog|मनोविज्ञान/i,"Psychology 2e","psychology-2e"],
    [/sociolog|समाजशास्त्र/i,"Introduction to Sociology 3e","introduction-sociology-3e"],
    [/calculus|derivatives?|integrals?|differentiation|समाकलन/i,"Calculus, Volume 1","calculus-volume-1"],
    [/biology|genetic|mitosis|dna|cell cycle|जीवविज्ञान/i,"Biology 2e","biology-2e"],
    [/mechanics|newton|kinematics|oscillation|thermodynamics|भौतिकी/i,"University Physics, Volume 1","university-physics-volume-1"],
    [/data structures?|linked lists?|binary trees?|binary search|hash table|stack and queue/i,"Open Data Structures · Python PDF","https://opendatastructures.org/ods-python.pdf"],
    [/python|पाइथन/i,"Harvard CS50 · Python lectures","https://cs50.harvard.edu/python/"],
    [/deep learning|neural network|backpropagation/i,"Deep Learning · online book","https://www.deeplearningbook.org/"],
    [/linear algebra|matrices|eigenvalue|eigenvector|matrix/i,"MIT · Linear Algebra lectures","https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/"]
  ];
  const relevant=q=>books.filter(([pattern])=>pattern.test(q));
  const rows=relevant(unit);
  return (rows.length?rows:relevant(course)).slice(0,3).map(([,name,path])=>
    path.startsWith("https://")?[name,path]:["OpenStax · "+name,"https://openstax.org/details/books/"+path]);
}

export function resourceFinder(root,{university="",topic="",subject=""}){
  root.innerHTML=`<details class="resource-box"><summary>Find a syllabus, past papers or lessons</summary>

    <p>Enter your university, degree, semester, paper code and year for specific results. Check the academic year before studying.</p>
    <div class="edit-grid">${textInput("campus","University",university,120)}${textInput("paper","Course or paper",subject,140)}</div>
    <div class="edit-grid">${textInput("unit","Topic",topic,160)}${textInput("year","Semester, paper code or year","",90)}</div>
    <div class="lineup">${action("lookup","Look up university")}</div>
    <div class="uni-result" role="status"></div><div class="resource-links"></div>
    <div class="indexed-papers"></div>
    <p>Search links open the provider’s results. Availability depends on the institution. A roadmap or practice quiz is not an official paper.</p>
  </details>`;
  const $=s=>root.querySelector(s),value=n=>$('[name="'+n+'"]').value.trim();
  paperFinder($(".indexed-papers"),university,subject,topic);
  const result=$(".uni-result"),lookup=$('[data-do="lookup"]');
  let selected="",token=0;
  function draw(){
    const uni=value("campus"),paper=value("paper"),year=value("year"),unit=value("unit");
    const hit=official.find(([rx])=>rx.test(uni));
    const domain=selected||hit?.[1]||"";
    const target=domain?"site:"+domain:uni+" official university";
    const scope=[target,paper,year].filter(Boolean).join(" ");
    const q=[paper,unit].filter(Boolean).join(" ")||"college courses";
    const direct=[...(hit?.[2]||[])];
    const alternatives=studyAlternatives(unit,paper);
    if(/\bgate\b/i.test(q))direct.push(["GATE papers","https://gate2027.iitm.ac.in/download"]);
    if(domain)direct.push([domain,"https://"+domain+"/"]);
    const channel=/medicine|anatomy|mbbs|biochem|physiology/i.test(q)?"Ninja Nerd":/economics|math|statistic|calculus/i.test(q)?"Khan Academy":"NPTEL";
    $(".resource-links").innerHTML=(alternatives.length?'<h4>Read or watch a different explanation</h4><div>'+resourceLinks(alternatives)+"</div>":"")+
      (direct.length?'<h4>University & exam portals</h4><div>'+resourceLinks(direct)+"</div>":"")+
      "<h4>Search "+esc(domain||"the web")+"</h4><div>"+resourceLinks([
        ["Syllabus",searchURL(scope+" syllabus curriculum")],
        ["Previous papers",searchURL(scope+" previous year question paper filetype:pdf")],
        ["Study PDFs",searchURL(scope+" "+unit+" lecture notes filetype:pdf")]
      ])+"</div><h4>Try another explanation</h4><div>"+resourceLinks([
        [channel+" on YouTube",youtubeURL(channel+" "+(unit||paper))],["Videos in Hindi",youtubeURL(q+" lecture Hindi")],
        ["Videos in English",youtubeURL(q+" lecture English")],["NPTEL courses",searchURL("site:nptel.ac.in "+q)],
        ["Open course books",searchURL("site:egyankosh.ac.in "+q+" filetype:pdf")]
      ])+"</div>";
  }
  for(const node of root.querySelectorAll("input"))node.oninput=()=>{
    if(node.name==="campus"){token++;selected="";result.textContent="";lookup.disabled=false;}
    draw();
  };
  lookup.onclick=async()=>{
    const uni=value("campus");
    if(!uni){result.textContent="Enter a university name first.";return;}
    const known=official.find(([rx])=>rx.test(uni));
    if(known){selected=known[1];draw();result.textContent="Searching within "+selected;return;}
    const version=++token;
    result.textContent="Looking up the university on Wikidata…";lookup.disabled=true;
    const get=async params=>(await fetch("https://www.wikidata.org/w/api.php?"+new URLSearchParams({...params,format:"json",origin:"*"}),
      {signal:AbortSignal.timeout(10000),credentials:"omit",referrerPolicy:"no-referrer"})).json();
    try{
      const found=await get({action:"wbsearchentities",search:uni,language:"en",limit:6});
      const entries=found.search.filter(x=>/^Q\d+$/.test(x.id));
      if(!entries.length)throw Error();
      const data=await get({action:"wbgetentities",props:"claims",ids:entries.map(x=>x.id).join("|")});
      if(version!==token)return;
      const choices=entries.map(item=>({...item,domain:officialDomain(data.entities[item.id]?.claims?.P856?.[0]?.mainsnak?.datavalue?.value)})).filter(x=>x.domain);
      if(!choices.length)throw Error();
      result.textContent="Choose the matching website from Wikidata";
      for(const item of choices){
        const b=document.createElement("button");b.type="button";b.textContent=item.label+" · "+item.domain;
        b.onclick=()=>{selected=item.domain;result.textContent="Searching within "+selected;draw();};result.append(b);
      }
    }catch{if(version===token)result.textContent="No website confirmed. Try the full name or use the searches below.";}
    finally{if(version===token)lookup.disabled=false;}
  };
  draw();
}

export function worksheetPDF(pages){
  const bytes=s=>new TextEncoder().encode(s);
  const blocks=[],offsets=[0];let length=0;
  const write=value=>{const b=typeof value==="string"?bytes(value):value;blocks.push(b);length+=b.length;};
  const obj=(n,body)=>{offsets.push(length);write(n+" 0 obj\n"+body+"\nendobj\n");};
  write("%PDF-1.4\n");
  obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
  obj(2,`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>3+3*i+" 0 R").join(" ")}] >>`);
  pages.forEach((jpeg,i)=>{
    const n=3+3*i;
    obj(n,`<< /Type /Page /MediaBox [0 0 595 842] /Parent 2 0 R /Resources << /XObject << /I ${n+1} 0 R >> >> /Contents ${n+2} 0 R >>`);
    offsets.push(length);
    write(`${n+1} 0 obj\n<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    write(jpeg);write("\nendstream\nendobj\n");
    const body="q 595 0 0 842 0 0 cm /I Do Q\n";
    obj(n+2,`<< /Length ${body.length} >>\nstream\n${body}endstream`);
  });
  const xref=length;
  write("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
  for(const offset of offsets.slice(1))write(String(offset).padStart(10,"0")+" 00000 n \n");
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(blocks,{type:"application/pdf"});
}

export function saveSheet(title,sections,filename="LearnMate-assignment.pdf"){
  // Browser text shaping preserves Indic scripts and equations in the PDF.
  const canvas=document.createElement("canvas");canvas.width=1190;canvas.height=1684;
  const ctx=canvas.getContext("2d"),pages=[];
  let y;
  function start(){
    ctx.fillStyle="white";ctx.fillRect(0,0,1190,1684);ctx.fillStyle="#164b45";ctx.fillRect(0,0,1190,128);
    ctx.fillStyle="#fff";ctx.font="bold 35px sans-serif";ctx.fillText("LearnMate    /    "+title,80,79,1020);
    ctx.fillStyle="#55726e";ctx.font="22px sans-serif";ctx.fillText("LearnMate     ·     "+(pages.length+1),80,1620);
    y=210;
  }
  function flush(){
    const img=atob(canvas.toDataURL("image/jpeg",0.91).split(",")[1]);
    pages.push(Uint8Array.from(img,c=>c.charCodeAt(0)));
  }
  start();
  for(const [heading,body] of sections){
    for(const [idx,part] of [heading,body].entries()){
      const style=()=>{ctx.fillStyle=idx?"#213534":"#106858";ctx.font=(idx?"29px":"bold 34px")+" sans-serif";};
      function line(s){
        if(y>(idx?1530:1430)){flush();start();}
        style();ctx.fillText(s,80,y,1020);y+=idx?48:59;
      }
      style();
      for(const paragraph of String(part).split("\n")){
        let pending="";
        for(const word of paragraph.split(/\s+/)){
          if(pending&&ctx.measureText(pending+" "+word).width>1010){line(pending);pending="";}
          pending+=(pending?" ":"")+word;
        }
        line(pending);
      }
      y+=idx?32:5;
    }
  }
  flush();
  const url=URL.createObjectURL(worksheetPDF(pages));
  const link=document.createElement("a");link.href=url;link.download=filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function quizData(value){
  const qs=value?.questions,assignment=value?.assignment;
  if(!Array.isArray(qs)||qs.length!==3||!Array.isArray(assignment)||assignment.length!==3)throw Error("Please generate a fresh quiz.");
  const questions=qs.map(q=>{
    const question=cut(q.question,500),why=cut(q.why,650),options=Array.isArray(q.options)?q.options.map(x=>cut(x,320)):[];
    if(!question||!why||options.length!==4||options.some(x=>!x)||new Set(options).size!==4||
       !Number.isInteger(q.answer)||q.answer<0||q.answer>3)throw Error("Please generate a fresh quiz.");
    return {question,why,options,answer:q.answer};
  });
  const tasks=assignment.map(t=>cut(t?.task||t?.question||t,660));
  if(tasks.some(t=>!t))throw Error("Please regenerate the assignment.");
  return {questions,tasks};
}

export function quizReview(questions,chosen){
  if(questions.length!==3||questions.some((q,i)=>!q.options[chosen[i]]))throw Error("Choose one answer for every question.");
  const missed=[],sections=[];
  questions.forEach((q,i)=>{
    const correct=Number(chosen[i])===q.answer;
    if(!correct)missed.push({question:q.question,pick:q.options[chosen[i]],answer:q.options[q.answer]});
    sections.push([`${i+1}. ${q.question}`,`Your answer: ${q.options[chosen[i]]}\n${correct?"Correct":"Expected: "+q.options[q.answer]}\n${q.why}`]);
  });
  return {score:questions.length-missed.length,missed,sections};
}

export function quizCoaching(data,missed,language){
  const reference={lesson:oneLine(data.name,160),subject:oneLine(data.subject,100),level:oneLine(data.level,50)};
  const errors=missed.map(m=>[oneLine(m.question,150),oneLine(m.pick,80),oneLine(m.answer,80)].join(" / ")).join("\n");
  const question="Help me understand my mistakes. Below are question / my answer / proposed answer. Check the answer key first. Use a different example, then ask one short follow-up question.\n"+errors;
  return {question,reference,language:["English","Hindi"].includes(language)?language:"Same language",history:[]};
}

export function mountPractice(root,data){
  root.innerHTML=`<div class="campus tools">
    <div class="saved-term"></div>
    <div class="quiz-box"><div class="lineup">${action("quiz","Quick quiz & assignment",true)}<select aria-label="Quiz language"><option>English</option><option>Hindi</option><option>Same as topic</option></select></div>
    <p>3 questions and a practice PDF on ${esc(data.name)}. Cloudflare processes the topic, course, level and language.</p>
    <div role="status" class="quiz-status"></div><div class="quiz"></div></div>
    <div class="quick-material"></div><div class="finder"></div></div>`;
  const $=s=>root.querySelector(s),quiz=$(".quiz"),btn=$('[data-do="quiz"]'),status=$(".quiz-status");
  resourceFinder($(".finder"),{subject:data.subject,topic:data.name,university:data.university});
  showSavedSemester($(".saved-term"),data.resources,data.directory);
  const choices=studyAlternatives(data.name,data.subject);
  if(choices.length)$(".quick-material").innerHTML='<div class="resource-box term-sources"><b>Another way to learn this</b><div>'+resourceLinks(choices)+"</div></div>";
  btn.onclick=async()=>{
    const language=$("select").value;
    btn.disabled=true;status.textContent="Writing your quiz…";
    try{
      const text=`Course: ${data.subject}\nLevel: ${data.level}\nTopic: ${data.name}\nQuiz language: ${language}`;
      const {questions,tasks}=quizData(await online("quiz",{text},AbortSignal.timeout(45000)));
      if(!root.isConnected)return;
      const sections=[[data.name,data.subject+"   ·   "+data.level+"\nComplete all three exercises. Show your reasoning."],...tasks.map((t,i)=>["Task "+(i+1),t+"\n\n_____________________________________________________"])];
      quiz.innerHTML=`<div class="lineup"><strong>Practice set</strong>${action("pdf","Download assignment PDF")}</div>`+
        questions.map((q,i)=>`<fieldset><legend>${i+1}. ${esc(q.question)}</legend>${q.options.map((o,j)=>`<label><input type="radio" name="q${i}" value="${j}"> ${esc(o)}</label>`).join("")}<p class="why"></p></fieldset>`).join("")+
        action("grade","Check answers",true)+'<div role="status" class="grade"></div><p>AI-generated practice. Check disputed answers with your course material.</p>';
      status.textContent="";btn.textContent="New quiz";
      $('[data-do="pdf"]').onclick=()=>saveSheet("Assignment",sections);
      $('[data-do="grade"]').onclick=()=>{
        const chosen=questions.map((q,i)=>$('input[name="q'+i+'"]:checked')?.value);
        if(chosen.includes(undefined)){$(".grade").textContent="Choose one answer for every question.";return;}
        const {score,sections:review,missed}=quizReview(questions,chosen);
        questions.forEach((q,i)=>{
          const correct=Number(chosen[i])===q.answer;

          quiz.querySelectorAll(".why")[i].textContent=(correct?"Correct. ":"Review · "+q.options[q.answer]+". ")+q.why;
        });
        for(const control of quiz.querySelectorAll("input"))control.disabled=true;
        $('[data-do="grade"]').hidden=true;
        const grade=$(".grade"),summary=score+"/3 · "+Math.round(score*100/3)+"%";
        grade.innerHTML=`<p>${summary} · ${score===3?"Try a harder problem next.":"Review the missed concepts before retrying."}</p>
          <div class="lineup">${action("results","Download quiz review PDF")}${missed.length?action("help-missed","Explain my mistakes",true):""}</div>
          ${missed.length?'<p>For an explanation, your missed questions and selected answers go to Cloudflare.</p><div class="quiz-advice" role="status"></div>':""}`;
        $('[data-do="results"]').onclick=()=>saveSheet("Quiz review",[[data.name,summary],...review]);
        const help=$('[data-do="help-missed"]');
        if(help)help.onclick=async()=>{
          const box=$(".quiz-advice");
          help.disabled=true;box.textContent="Reviewing your answers…";
          try{
            const response=await streamAnswer(quizCoaching(data,missed,language),AbortSignal.timeout(45000),text=>{box.textContent=text;});
            box.textContent=response;help.hidden=true;
          }catch(e){box.textContent=friendlyError(e);help.disabled=false;}
        };
      };
    }catch(err){status.textContent=errMsg(err);}
    finally{btn.disabled=false;}
  };
}

let paperData;
const paperSources=["University of Delhi","Anna University","IGNOU","GATE","Medical colleges"];
const normalizePaper=v=>v.toLowerCase().replace(/[^\p{L}\p{M}\d]/gu,"");

export function findPapers(data,school,term){
  const words=term.trim().split(/\s+/).map(normalizePaper).filter(Boolean);
  return data.filter(row=>(!school||row[1]===school)&&words.every(w=>normalizePaper(row[2]+" "+row[1]).includes(w)));
}

export function paperFinder(root,uni,subject,unit){
  const host=official.find(([rx])=>rx.test(uni))?.[1];
  const selected=({"du.ac.in":"University of Delhi","annauniv.edu":"Anna University","ignou.ac.in":"IGNOU"})[host]||(/\bgate\b/i.test(subject)?"GATE":"");
  root.innerHTML=`<div class="paper-shelf"><h4>Official PDF directory</h4>
    <p>Course syllabi, university notices and past papers from selected institutions. Use the search below for other universities.</p>
    <div class="edit-grid"><label>Source<select aria-label="Filter PDFs by source"><option value="">All sources</option>${paperSources.map(n=>`<option ${n===selected?"selected":""}>${n}</option>`).join("")}</select></label>
    <label>Title or paper code<input type="search" aria-label="Search official PDFs" placeholder="Economics, CS, BANS-183…" maxlength="100"></label></div>
    <div class="paper-count" role="status"></div><div class="paper-results"></div>${action("more","Show more")}</div>`;
  const $=s=>root.querySelector(s),input=$("input"),select=$("select"),more=$("button"),count=$(".paper-count");
  more.hidden=true;
  let size=5;
  function show(data){
    const found=findPapers(data,select.value,input.value);
    count.textContent=found.length?found.length+" matching links · Check your course and year":"No directory match. Try a shorter title or search the university below.";
    $(".paper-results").innerHTML=found.slice(0,size).map(([kind,school,title,url])=>
      `<a target="_blank" rel="noopener noreferrer" href="${esc(url)}"><span>${esc(school)} · ${kind==="Paper"?"Past paper":"Curriculum"} · PDF ↗</span>${esc(title)}</a>`).join("");
    more.hidden=found.length<=size;
  }
  async function load(){
    try{
      count.textContent="Opening the directory…";
      // Inline Streamlit modules have a blob: base URL.
      const url=import.meta.url.startsWith("blob:")?"https://shreyashkaushal42111-beep.github.io/learnmate-agentic-ai/papers.json":new URL("./papers.json",import.meta.url);
      paperData??=fetch(url,{credentials:"omit",referrerPolicy:"no-referrer"}).then(async response=>{
        if(!response.ok)throw Error("Directory");
        const records=await response.json();
        return records.filter(row=>/^https:\/\/(?:www\.du\.ac\.in|cac\.annauniv\.edu|webservices\.ignou\.ac\.in|gate2027\.iitm\.ac\.in|gsuniversity\.ac\.in|ssahe\.edu\.in|bldedu\.ac\.in)\/.+\.pdf$/i.test(row[3]));
      });
      const data=await paperData;
      if(!input.value){
        const match=[unit,subject,...subject.split(/\s+/).filter(s=>s.length>=5)].find(v=>v&&findPapers(data,selected,v).length);
        if(match)input.value=match;
      }
      input.oninput=select.onchange=()=>{size=5;show(data);};
      more.onclick=()=>{size+=10;show(data);};
      show(data);
    }catch{paperData=null;count.textContent="Directory unavailable. Use the university search below.";}
  }
  const details=root.closest("details");
  details.addEventListener("toggle",()=>{if(details.open&&!more.onclick)load();});
}
