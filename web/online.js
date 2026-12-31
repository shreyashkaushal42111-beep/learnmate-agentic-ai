// Shared by GitHub Pages and the Streamlit components. No account tokens enter the tutor.
export const tutorHost="https://learnmate-tutor.learnmate-agentic-ai.workers.dev";

export async function online(path,body,signal){
  const audio=path==="voice";
  const response=await fetch(tutorHost+"/"+path,{method:"POST",credentials:"omit",referrerPolicy:"no-referrer",
    signal,cache:"no-store",headers:{"Content-Type":audio?body.type:"application/json"},
    body:audio?body:JSON.stringify(body)});
  if(!response.ok)throw Error(response.status===429?"limit":"unavailable");
  return path==="ask"?response:response.json();
}

export function friendlyError(error){
  return error.message==="limit"?"The tutor has reached its limit. Please try later.":
    "Couldn’t reach the tutor. Check your connection and try again.";
}

// Explicit start, stop and cancel. A transcript is always editable before submission.
export function dictation(container,field){
  const button=document.createElement("button"),cancel=document.createElement("button"),info=document.createElement("span");
  button.type=cancel.type="button";
  button.textContent="Speak";button.className="lm-mic";cancel.textContent="Cancel";cancel.hidden=true;
  info.setAttribute("role","status");
  container.classList.add("voice-row");
  container.append(button,cancel,info);
  let current;
  const release=job=>{
    clearTimeout(job?.timer);
    job?.stream?.getTracks().forEach(t=>t.stop());
    job?.observer?.disconnect();
  };
  function reset(message=""){
    const job=current;current=null;
    job?.abort.abort();
    if(job?.recorder?.state==="recording")job.recorder.stop();
    release(job);
    button.disabled=false;button.textContent="Speak";cancel.hidden=true;
    info.textContent=message;
  }
  cancel.onclick=()=>reset();
  const fallback="Type or use your keyboard’s microphone instead.";
  button.onclick=async()=>{
    if(current?.recorder?.state==="recording"){
      button.disabled=true;current.recorder.stop();return;
    }
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){reset(fallback);return;}
    const job={abort:new AbortController()};current=job;
    cancel.hidden=false;button.disabled=true;info.textContent="Allow the microphone to start.";
    try{
      job.stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(job!==current||!container.isConnected){release(job);return;}
      const chunks=[],r=job.recorder=new MediaRecorder(job.stream,{audioBitsPerSecond:48000});
      r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      r.onerror=()=>{if(current===job)reset(fallback);};
      r.onstop=async()=>{
        release(job);
        if(current!==job||!container.isConnected)return;
        const blob=new Blob(chunks,{type:(r.mimeType||chunks[0]?.type||"audio/webm").split(";")[0]});
        if(blob.size>2500000||blob.size<200){reset("Please record a shorter, clear sentence.");return;}
        info.textContent="Transcribing…";button.disabled=true;
        job.timer=setTimeout(()=>job.abort.abort(),32000);
        job.observer.observe(document,{subtree:true,childList:true});
        try{
          const result=await online("voice",blob,job.abort.signal);
          if(current!==job||!container.isConnected)return;
          if(!result.text){reset("No speech detected. Try again.");return;}
          const full=(field.value+" "+result.text).trim();
          field.value=full.slice(0,field.maxLength>0?field.maxLength:6000);
          field.dispatchEvent(new Event("input",{bubbles:true}));
          field.focus();
          reset(full.length>field.value.length?"Text limit reached. Check the transcript.":"Review the text before sending.");
        }catch(err){if(current===job)reset(err.message==="limit"?friendlyError(err):"Voice unavailable. "+fallback);}
      };
      job.observer=new MutationObserver(()=>{if(!container.isConnected&&current===job)reset();});
      job.observer.observe(document,{subtree:true,childList:true});
      r.start();button.disabled=false;button.textContent="Stop recording";
      info.textContent="Listening · up to 60 seconds";
      job.timer=setTimeout(()=>{if(r.state==="recording")r.stop();},60000);
    }catch{if(job===current)reset("Microphone unavailable. "+fallback);}
  };
  return ()=>reset();
}

export async function streamAnswer(payload,signal,onText){
  const response=await online("ask",payload,signal);
  if(!response.body||!response.headers.get("content-type")?.includes("text/event-stream"))throw Error("invalid");
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let pending="",answer="",complete=false;
  function consume(line){
    if(!line.startsWith("data:"))return;
    const raw=line.slice(5).trim();
    if(!raw)return;
    if(raw==="[DONE]"){complete=true;return;}
    const event=JSON.parse(raw);
    if(event.error||event.errors?.length)throw Error("unavailable");
    const choice=event.choices?.[0],content=choice?.delta?.content??event.response;
    if(typeof content==="string"&&content){
      answer+=content;
      if(answer.length>12000)throw Error("invalid");
      onText(answer);
    }
    if(choice?.finish_reason==="length")throw Error("length");
    if(choice?.finish_reason==="stop")complete=true;
  }
  try{
    while(!complete){
      signal.throwIfAborted();
      const {done,value}=await reader.read();
      pending+=decoder.decode(value,{stream:!done});
      const lines=pending.split("\n");
      pending=lines.pop();
      if(pending.length>32768)throw Error("invalid");
      for(const line of lines)consume(line);
      if(done){consume(pending);break;}
    }
    if(!complete||!answer.trim())throw Error("interrupted");
    return answer.trim();
  }finally{reader.cancel().catch(()=>{});}
}
