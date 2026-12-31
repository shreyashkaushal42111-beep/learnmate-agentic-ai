import {dictation,streamAnswer,friendlyError} from "./online.js";
import {resourceFinder} from "./campus.js";
const CLIP = (value,n) => String(value||"").trim().slice(0,n);
const words = s => new Set((s.toLowerCase().match(/[\p{L}\p{M}\d+#]+/gu)||[]).filter(w=>
  w.length>1 && !/^(the|and|you|with|this|that|have|about|into|give|what|how|can|would|from|your|for|explain|notes?|topic|my|in|of|an|is|it|to|me|please|example|plan|mujhe|ko|ka|ke|ki|se|kya|hai|mein|samjhao|batao|hindi|english|समझाओ|मेरे|है|में|को|की|के|का|नोट्स|कैसे|क्या)$/u.test(w)));
const overlap=(a,b)=>[...a].filter(w=>b.has(w)).length;
const mentionNotes = /(?:\bnotes?\b|notebook|लिखा|नोट|likha|revision)/i;

export function languageFor(question,choice="Auto",previous="English"){
  if(choice==="English"||choice==="Hindi")return choice;
  if(/\b(?:in english|english (?:me|mein|please))\b/i.test(question))return "English";
  if(/[\u0900-\u097f]|\b(hindi|hinglish|kaise|kya|kyu+n?|kyon|samjha\w*|samajh\w*|batao|bhai|mera|meri|mere|mujhe|hai|hota|hoti|karo|agle|agla|sikhao|btao|padh\w+)\b/i.test(question))return "Hindi";
  if(/[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(question))return "Same language";
  if(/^(why|how|again|simpler|another example|more|and then|one more)[?!. ]*$/i.test(question))return previous;
  return "English";
}

export function retrieve(data,question,includeNotes=true,previous=""){
  const {rows}=data, focus=rows.find(r=>r.id===data.focus)||rows.find(r=>!r.done)||rows[0];
  const terms=words(question), prior=words(previous);
  const follow=terms.size<3 && /more|why|again|that|it|और|क्यों|इसे|समझाओ|सकते|isko|kyu|aur/i.test(question);
  const rank=rows.map(r=>{
    const note=includeNotes ? (r.note||"").trim() : "";
    const tokens=words(r.name+" "+r.topic);
    const score=overlap(terms,words(r.name))*7+overlap(terms,tokens)*3+
      overlap(terms,words(note))*4+(follow?overlap(prior,tokens):0)+(r===focus?0.5:0);
    return {r,note,score};
  }).sort((a,b)=>b.score-a.score);
  // The visible lesson takes precedence over keywords used only for an example.
  const current=/\b(?:this|current|today's|my current)\s+(?:lesson|topic|chapter)|\b(?:is|aaj ka) (?:lesson|topic)|इस (?:पाठ|टॉपिक|अध्याय)|^explain with an example$/i.test(question);
  const requestedWeek=question.match(/(?:week|सप्ताह)\s*(\d+)/i);
  const week=requestedWeek && rank.find(x=>x.r.week===Number(requestedWeek[1]))?.r;
  const target=current?focus:week||rank[0].r;
  const notes=rank.filter(x=>x.note && (current ? x.r===focus : week ? x.r.week===week.week : x.score>0||mentionNotes.test(question)))
      .slice(0,3).map(x=>({lesson:x.r.name,text:CLIP(x.note,490)}));
  if(includeNotes && mentionNotes.test(question) && data.resources && notes.length<3)
    notes.push({lesson:"Project resources",text:CLIP(data.resources,360)});
  return {target,focus,notes,matched:!!(current||week||rank[0].score>1),next:rows.find(r=>!r.done),
    finished:rows.filter(r=>r.done).length,total:rows.length};
}

// Exact fractions for short arithmetic questions. Only arithmetic tokens enter
// the parser. No code or model-generated expressions are ever executed.
export function calculate(input,lang="English"){
  const hi=lang==="Hindi";
  let raw=input.toLowerCase().replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406))
    .replace(/^(?:what(?:'s| is)|calculate|solve|find|evaluate|कितना है|हल करो)\s+/i,"")
    .split(/[?？।]/)[0].replace(/(?:का\s+)?(?:मान\s+)?(?:कितना|क्या)\s*है\s*$/,"")
    .replace(/(?:\s+(?:is|है))?[.!]\s*$/,"").trim();
  raw=raw.replace(/\b(?:one )?half (?:of )?/g,"1/2 × ").replace(/\b(?:one |a )?quarter of /g,"1/4 × ")
    .replace(/^(.+?)\s+का\s+आधा$/, "1/2 × ($1)").replace(/^(.+?)\s+का\s+([\d.]+%)$/, "$2 × ($1)")
    .replace(/\s+of\s+/g," × ").replaceAll("÷","/").replaceAll("×","*").replaceAll("−","-");
  if(!raw || raw.length>100 || !/[+\-*/%]/.test(raw) || /[^\d\s.+*/%()-]/.test(raw))return "";
  const tokens=raw.match(/\d+(?:\.\d+)?|[^\s]/g)||[];
  let index=0;
  function reduce(a,b){
    if(!b)throw Error("zero");
    if(b<0n){a=-a;b=-b;}
    let x=a<0n?-a:a,y=b;
    while(y)[x,y]=[y,x%y];
    return [a/x,b/x];
  }
  const show=([n,d])=>d===1n?String(n):n+"/"+d;
  function atom(){
    const t=tokens[index++];
    if(t==="-"){const [n,d]=atom();return [-n,d];}
    let value;
    if(t==="("){value=sum();if(tokens[index++]!==")")throw Error("syntax");}
    else{
      if(!t||!/^\d/.test(t))throw Error("syntax");
      value=reduce(BigInt(t.replace(".","")),10n**BigInt(t.split(".")[1]?.length||0));
    }
    if(tokens[index]==="%"){index++;value=reduce(value[0],value[1]*100n);}
    return value;
  }
  function product(){
    let [a,b]=atom();
    while(["*","/"].includes(tokens[index])){
      const op=tokens[index++], [c,d]=atom();
      [a,b]=op==="*"?reduce(a*c,b*d):reduce(a*d,b*c);
    }
    return [a,b];
  }
  function sum(){
    let [a,b]=product();
    while(["+","-"].includes(tokens[index])){
      const op=tokens[index++],[c,d]=product();
      [a,b]=reduce(a*d+(op==="+"?1n:-1n)*b*c,b*d);
    }
    return [a,b];
  }
  try{
    const result=sum();
    if(index!==tokens.length)return "";
    const expression=raw.replaceAll("*","×");
    const step=raw.match(/^(\d+)\/(\d+)\s*\*\s*\(?(\d+)\/(\d+)\)?$/);
    let why="";
    if(step){
      const [,a,b,c,d]=step;
      why=(hi?"अंशों को आपस में और हरों को आपस में गुणा करें।":"Multiply the numerators together and the denominators together.")+
        "\n("+a+" × "+c+") / ("+b+" × "+d+") = "+show(result);
    }else if(raw.includes("%"))why=hi?"प्रतिशत को 100 से भाग देकर गुणा करें।":"Divide the percentage by 100 before multiplying.";
    else if(/[+*]/.test(raw)&&/[*/]/.test(raw))why=hi?"पहले कोष्ठक, फिर गुणा और भाग, फिर जोड़ और घटाव करें।":"Evaluate parentheses first, then multiplication and division, then addition and subtraction.";
    return expression+" = "+show(result)+(why?"\n\n"+why:"");
  }catch(e){return e.message==="zero"?(hi?"शून्य से भाग परिभाषित नहीं है।":"Division by zero is undefined."):"";}
}

export function directAnswer(question,info,lang,includeNotes){
  const hi=lang==="Hindi", {next,finished,total,notes}=info, q=question.trim();
  const computed=calculate(q,lang);
  if(computed)return computed;
  if(/^(?:what(?:'s| is) (?:my )?progress|show (?:my )?progress|how many (?:topics|lessons).*(?:left|done|completed|finished)|(?:my )?progress|(?:mera |meri )?progress (?:kya|kitn[ai]) hai|मेरी प्रगति.*|कितने (?:पाठ|टॉपिक).*)[?!. ।]*$/i.test(q))
    return hi?total+" में से "+finished+" टॉपिक पूरे हैं। "+(total-finished)+" बाकी हैं।":
      "You have completed "+finished+" of "+total+" topics. "+(total-finished)+" remain.";
  if(/^(?:what (?:should I (?:study|learn|do)|is) next|what's next|next (?:lesson|topic)|ab kya padh\w*|agla topic.*|अब क्या पढ़.*|अगला (?:पाठ|टॉपिक).*)[?!. ।]*$/i.test(q))
    return next?(hi?"अगला टॉपिक":"Next lesson")+" · "+next.name+" · "+(hi?"सप्ताह ":"Week ")+next.week+"\n\n"+next.practice:
      (hi?"सभी टॉपिक पूरे हैं। अब अपना प्रोजेक्ट और रिव्यू देखें।":"You finished every topic. Review your work and finish the project.");
  if(mentionNotes.test(q)&&!includeNotes)return hi?"नोट्स पर जवाब पाने के लिए Use notes चालू करें।":"Turn on Use notes to ask about your notes.";
  if(!notes.length && /my notes|mere notes|मेरे नोट|मेरी नोट/i.test(q))
    return hi?"अभी कोई संबंधित नोट नहीं मिला। पहले पाठ में My notes खोलकर नोट लिखें।":"I couldn't find a relevant note. Add one under My notes in the lesson first.";
  if(/^(?:show (?:me )?my notes|my notes|mere notes dikhao|मेरे नोट्स दिखाओ)[?!. ।]*$/i.test(q)){
    if(!notes.length)return hi?"इस प्लान में अभी कोई नोट नहीं है।":"There are no saved notes in this plan yet.";
    return notes.map(n=>n.lesson+"\n"+n.text).join("\n\n");
  }
  return "";
}

export function promptFor(data,info,query,language,turns=[]){
  const {target,focus,notes,next,finished,total,matched}=info;
  const explicit=/\b(this lesson|lesson|progress|plan|week|project|course|practice|quiz|my course|mera|mere|isko|yeh|ye)\b|इसे|यह|मेरे|पाठ|सप्ताह|प्लान|नोट|^explain with an example$/i.test(query);
  const related=matched||explicit||mentionNotes.test(query)||/\b(syllabus|semester|pyq|stuck|struggling|revise|roadmap|samajh|dikkat|restart)\b|समझ|दिक्कत|सिलेबस|सेमेस्टर/i.test(query);
  const context={level:CLIP(data.level,50)};
  if(related){
    Object.assign(context,{subject:CLIP(data.subject,100),lesson:CLIP(target.name,160),week:target.week,
      concept:CLIP(target.intro,310),practice:CLIP(target.practice,230),notes:notes.map(n=>({lesson:CLIP(n.lesson,160),text:CLIP(n.text,490)}))});
    if(data.includeBackground&&data.resources)context.background=CLIP(data.resources,720);
    if(/next|schedule|progress|project|plan|remaining|practice|अगला|प्रोजेक्ट|प्लान|अभ्यास/i.test(query)){
      Object.assign(context,{project:CLIP(data.project,110),progress:finished+"/"+total,
        current:CLIP(focus.name,160),next:CLIP(next?.name||"Complete",160),task:CLIP(target.task,180)});
    }
    if(/plan|schedule|week|revise|roadmap|syllabus|semester|pyq|सिलेबस|सेमेस्टर|पूरे|प्लान|हफ्त|सप्ताह/i.test(query)){
      context.outline=CLIP(data.rows.map(r=>"W"+r.week+" "+r.name+(r.done?" ✓":"")).join(", "),750);
    }
  }
  const history=turns.filter(t=>t.answer).slice(-2).map(t=>({
    question:CLIP(t.question,240),answer:CLIP(t.answer,430)
  }));
  return {question:CLIP(query,1200),language,reference:context,history};
}

function renderAnswer(container,value){
  container.replaceChildren();
  // Render model output as text only. No remote images, links or HTML.
  value.split("```").forEach((part,i)=>{
    if(i%2){
      const block=document.createElement("pre");
      block.textContent=part.replace(/^[a-z0-9+#-]{0,20}\n/i,"").trimEnd();
      container.append(block);
    }else{
      part.split("**").forEach((text,index)=>{
        const node=document.createElement(index%2?"strong":"span");
        node.textContent=text.replace(/^#{1,4}\s+/gm,"");
        container.append(node);
      });
    }
  });
}

export function createTutor(root,data){
  root.innerHTML=`<div class="tutor">
    <div class="tu-top"><div><span class="tu-topic"></span><h2>AI tutor</h2></div>
      <div class="tu-actions"><select aria-label="Answer language">
        <option value="Auto">Auto language</option><option value="Hindi">Hindi</option><option value="English">English</option>
      </select><button type="button" class="tu-clear">Clear chat</button></div>
    </div>
    <div class="tu-tools"><label><input type="checkbox"> Use notes</label>
      <span class="tu-count"></span></div>
    <div class="tu-hint">Online · Cloudflare processes questions, relevant lesson details, recent chat and voice clips. Turn on Use notes to include excerpts and study background.</div>
    <div class="tu-log" role="log" aria-label="Tutor conversation" aria-live="polite"></div>
    <div class="tu-prompts"><button type="button">Explain with an example</button>
      <button type="button">Quiz me</button><button type="button">Explain my notes</button>
      <button type="button">What's next?</button></div>
    <form><textarea rows="2" maxlength="1200" aria-label="Study question" placeholder="Ask in Hindi, Hinglish or English…"></textarea>
      <button type="submit" class="tu-send">Ask</button></form>
    <div class="tu-voice"></div>
    <div class="campus tu-finder"></div>
    <div class="tu-state" role="status"></div>
    <div class="tu-hint">Check important answers against your course material.</div>
  </div>`;
  const $=s=>root.querySelector(s);
  const log=$(".tu-log"),language=$("select"),notes=$("input"),input=$("textarea"),
    send=$(".tu-send"),status=$(".tu-state"),form=$("form");
  const stopVoice=dictation($(".tu-voice"),input);
  function showSources(auto=false){
    const row=data.rows.find(r=>r.id===data.focus)||data.rows[0];
    const shelf=$(".tu-finder");
    resourceFinder(shelf,{subject:data.subject,topic:row.name,university:data.resources?.match(/^University: (.+)$/m)?.[1]||""});
    if(auto)shelf.querySelector("details").open=true;
  }
  showSources();
  let turns=[],activeJob=null,closed=false,previousLanguage="English";
  function updateStudy(value){
    data=value;
    const row=data.rows.find(r=>r.id===data.focus)||data.rows[0];
    $(".tu-topic").textContent="Week "+row.week+" · "+row.name;
    const count=data.rows.filter(r=>r.note?.trim()).length;
    $(".tu-count").textContent=notes.checked?
      count+" lesson note"+(count===1?"":"s")+(data.resources?" · Project resources":""):"Plan only";
  }
  function updateButtons(){
    const busy=!!activeJob;
    send.textContent=busy?"Stop":"Ask";
    input.readOnly=busy;
    language.disabled=busy;
    root.querySelectorAll(".tu-prompts button").forEach(b=>b.disabled=busy);
    $(".tu-voice").hidden=busy;
  }
  function clear(){
    const job=activeJob;
    activeJob=null;
    job?.abort();
    turns=[];stopVoice();
    previousLanguage="English";input.value="";status.textContent="";
    log.replaceChildren();
    const help=document.createElement("div");
    help.className="tu-intro";
    help.textContent="Ask about a lesson, your notes or a new topic. I can walk through an example, explain a mistake or quiz you.";
    log.append(help);
    updateButtons();
  }
  function bubble(role,text){
    log.querySelector(".tu-intro")?.remove();
    const node=document.createElement("div");
    node.className="tu-bubble "+role;
    node.textContent=text;
    log.append(node);
    log.scrollTop=log.scrollHeight;
    return node;
  }
  function completed(q,a,node,source,lang){
    renderAnswer(node,a);
    if(source){
      const ref=document.createElement("small");
      ref.className="tu-source";
      ref.textContent=source;
      node.append(ref);
    }
    if(lang!=="Same language")node.lang=lang==="Hindi"?"hi":"en";
    turns.push({question:q,answer:a});
    if(turns.length>12){
      turns.shift();log.firstChild?.remove();log.firstChild?.remove();
    }
    previousLanguage=lang;
    log.scrollTop=log.scrollHeight;
  }
  async function ask(raw){
    const question=raw.trim();
    if(activeJob||closed)return;
    if(!question){input.focus();return;}
    stopVoice();status.textContent="";
    const lang=languageFor(question,language.value,previousLanguage);
    const info=retrieve(data,question,notes.checked,turns.at(-1)?.question||"");
    input.value="";
    bubble("tu-user",question);
    const reply=bubble("tu-answer",lang==="Hindi"?"समझ रहा हूँ…":"Thinking…");
    const instant=directAnswer(question,info,lang,notes.checked);
    if(instant){
      completed(question,instant,reply,calculate(question,lang)?"Calculator":"Your study plan",lang);return;
    }
    const payload=promptFor({...data,includeBackground:notes.checked},info,question,lang,turns);
    const job=new AbortController();
    activeJob=job;updateButtons();
    let timeout=false;
    const timer=setTimeout(()=>{timeout=true;job.abort();},45000);
    try{
      const answer=await streamAnswer(payload,job.signal,text=>{
        if(job!==activeJob||job.signal.aborted)return;
        const follow=log.scrollHeight-log.scrollTop-log.clientHeight<80;
        reply.textContent=text;
        if(follow)log.scrollTop=log.scrollHeight;
      });
      if(job!==activeJob||job.signal.aborted)return;
      const source=payload.reference.notes?.length?"Notes · "+info.notes.map(n=>n.lesson).join(", "):
        payload.reference.subject?"AI · "+data.subject:"AI tutor";
      completed(question,answer,reply,source,lang);
      if(/youtube|resources?|past papers|previous year|pyq|pdf|syllabus|video|चैनल|पुराने पेपर|वीडियो|सिलेबस|पीडीएफ/i.test(question))showSources(true);
    }catch(err){
      if(activeJob!==job)return;
      const stopped=job.signal.aborted&&!timeout;
      reply.textContent=stopped?"Stopped.":err.message==="length"?reply.textContent+"\n\nReply cut short. Try a more specific question.":friendlyError(err);
      input.value=question;log.scrollTop=log.scrollHeight;
    }finally{
      clearTimeout(timer);
      if(activeJob===job){activeJob=null;status.textContent="";updateButtons();}
    }
  }
  input.onkeydown=e=>{
    if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){
      e.preventDefault();
      if(!activeJob)form.requestSubmit();
    }
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(activeJob){status.textContent="Stopping…";activeJob.abort();return;}
    ask(input.value);
  };
  root.querySelectorAll(".tu-prompts button").forEach(b=>b.onclick=()=>ask(b.textContent));
  $(".tu-clear").onclick=clear;
  notes.onchange=()=>{clear();updateStudy(data);};
  updateStudy(data);clear();
  return {update:updateStudy,dispose(){closed=true;activeJob?.abort();activeJob=null;turns=[];stopVoice();root.replaceChildren();}};
}

export default function desktopTutor({parentElement,data}){
  const root=parentElement.querySelector(".tutor-mount");
  if(!root)return;
  if(root.plan!==data.id){
    root.controller?.dispose();
    root.plan=data.id;
    root.controller=createTutor(root,data);
  }else root.controller.update(data);
}
