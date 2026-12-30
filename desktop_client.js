// The desktop component bundles the same Firebase client and validation code
// as the web app. Only plan data crosses the Streamlit boundary, never tokens.
const stamp=doc=>String(doc.updatedAt.seconds)+String(doc.updatedAt.nanoseconds).padStart(9,"0");

function desktopClient(root){
  let ctx,uid,feed,stop,request,online=false,sending=false,failed=false,started=false;
  let retryTimer,pairing=false,delay=2000;
  const line=root.querySelector(".line"), action=root.querySelector(".action");
  function show(description,label="",run=null){
    line.textContent=description;
    action.hidden=!run;
    action.textContent=label;
    action.onclick=run;
  }
  const login=async()=>{
    show("Waiting for Google…");
    try {await google();}
    catch(error){
      const problem=error.code==="auth/popup-blocked"?"Allow pop-ups for LearnMate.":
        error.code==="auth/popup-closed-by-user"?"Google sign-in canceled.":
        "Sign-in unavailable. Check your connection and use localhost.";
      show(problem,"Try again",login);
    }
  };
  function status(){
    if(failed || !uid || !feed)return;
    if(!online){show("Offline · Changes saved on this computer");return;}
    if(!request || request!==ctx.data.received || sending){show("Syncing…");return;}
    delay=2000;
    show("Synced","Sign out",logout);
    line.title=auth.currentUser.email;
  }
  function retry(){
    if(!uid || failed || auth.currentUser?.uid!==uid)return;
    failed=true;
    const resume=()=>start(pairing && !ctx.data.owner);
    show("Sync paused · Retrying automatically","Retry now",resume);
    retryTimer=setTimeout(resume,delay);
    delay=Math.min(delay*2,60000);
  }
  function send(items,pair=false,written=[]){
    if(!uid || auth.currentUser?.uid!==uid)return;
    request=crypto.randomUUID();
    ctx.setTriggerValue("feed",JSON.stringify({uid,request,items,pair,written}));
    status();
  }
  function start(pair){
    clearTimeout(retryTimer);
    pairing=pair;
    stop?.();
    request=null;failed=false;online=false;feed=null;
    const target=uid;
    show("Connecting to your plans…");
    stop=watch(target,values=>{
      if(uid!==target)return;
      if(!values){online=false;show("Waiting for connection · Local changes are saved");return;}
      online=true;
      try{
        const next=values.map(raw=>{
          const plan=readPlan(ctx.data.catalog,raw);
          if(!plan)throw new Error("Unsupported study plan");
          return {plan,version:stamp(raw)};
        });
        if(sending){feed=next;return;}
        if(!feed || feed.length!==next.length || next.some((v,i)=>feed[i].version!==v.version||feed[i].plan.id!==v.plan.id)){
          feed=next;
          send(next,pair);
        }else flush(ctx.data);
      }catch{retry();}
    },retry);
  }

  async function flush(payload){
    if(sending || !online || failed || !uid || uid!==payload.owner || !feed || request!==payload.received)return;
    if(!payload.create.length && !payload.patches.length){status();return;}
    const target=uid;
    sending=true;
    status();
    try{
      const written=[];
      if(payload.create.length){
        if(payload.create.some(p=>!readPlan(payload.catalog,p)))throw new Error("Check the plan");
        await importPlans(target,payload.create);
      }
      for(const patch of payload.patches){
        const ref=doc(plans(target),patch.id);
        const applied=await runTransaction(db,async tx=>{
          const current=await tx.get(ref);
          // A phone changed this plan after the desktop read it. Reconcile again
          // against the latest snapshot instead of overwriting the whole document.
          if(!current.exists() || stamp(current.data())!==patch.version)return;
          const fields=patch.edits.flatMap(([path,value])=>[
            new FieldPath(...path),value===null?deleteField():value
          ]);
          tx.update(ref,"updatedAt",serverTimestamp(),...fields);
          return true;
        });
        if(applied)written.push(patch);
      }
      // An acknowledgement must include the exact server version. Read only
      // changed plans, and keep any edits that arrived while this batch ran.
      const ids=[...payload.create,...payload.patches].map(p=>p.id);
      const confirmed=await Promise.all(ids.map(id=>getDocFromServer(doc(plans(target),id))));
      if(uid!==target)return;
      const latest=new Map(feed.map(v=>[v.plan.id,v]));
      for(const record of confirmed){
        const raw=record.data(),plan=readPlan(payload.catalog,raw);
        if(!plan)throw new Error("No server confirmation");
        const prior=latest.get(record.id),version=stamp(raw);
        if(!prior || prior.version<=version)latest.set(record.id,{version,plan});
      }
      feed=[...latest.values()];
      send(feed,false,written);
    }catch{retry();}
    finally{sending=false;status();}
  }

  function sessionChanged(user){
    line.removeAttribute("title");
    clearTimeout(retryTimer);
    stop?.();stop=null;
    pairing=false;
    root.querySelector(".cancel").hidden=true;
    uid=user?.uid;feed=null;request=null;failed=false;online=false;
    if(!user){show("Saved on this computer","Connect Google",login);return;}
    if(ctx.data.owner && ctx.data.owner!==uid){
      show("This workspace is linked to another account.","Sign out",logout);
    }else if(ctx.data.owner===uid){
      start(false);
    }else{
      const consent=()=>start(true);
      show("Sync all "+ctx.data.count+" local plans with "+user.email+" on this personal computer?","Enable sync",consent);
      const alt=root.querySelector(".cancel");
      alt.hidden=false;
      alt.onclick=()=>{alt.hidden=true;logout();};
      action.onclick=()=>{alt.hidden=true;consent();};
    }
  }
  return component=>{
    ctx=component;
    if(!started){
      started=true;
      show("Checking sync…");
      session(sessionChanged);
      return;
    }
    if(ctx.data.error){retry();return;}
    flush(ctx.data);
  };
}

export default function(component){
  const root=component.parentElement.querySelector(".sync");
  if(!root || location.hostname!=="localhost")return;
  if(!root.renderSync)root.renderSync=desktopClient(root);
  root.renderSync(component);
}
