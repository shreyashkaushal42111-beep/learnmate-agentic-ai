import {readPlan,guestCandidates,syncQueue,desktopPlans,comparePlans} from "./sync.js";

const $=s=>document.querySelector(s);
const hint="learnmate.signed-in";
const googleIcon='<img src="./google.svg" width="20" height="20" alt="">';
const googleControl=label=>'<button type="button" class="google" id="google" disabled>'+
  googleIcon+'<span>'+label+'</span></button><p class="issue google-help" role="alert" hidden></p>';
const notices={
  loading:"Loading your plans…",ready:"Synced",saving:"Saving…",
  failed:"Changes not saved. Stay on this page and retry.",
  offline:"Waiting for a connection. Keep this tab open.",
  unavailable:"Could not load your plans. Check your connection.",
  partial:"Some plans could not be opened. Their saved copies are unchanged."
};

function message(error){
  switch(error.code) {
    case "auth/invalid-email":return "Enter a valid email address.";
    case "auth/email-already-in-use":return "This email is registered. Log in or reset your password.";
    case "auth/weak-password":return "Choose a stronger password with at least 8 characters.";
    case "auth/invalid-credential":case "auth/user-not-found":case "auth/wrong-password":
      return "Check your email and password, or reset your password.";
    case "auth/too-many-requests":return "Please wait a few minutes and try again.";
    case "auth/user-disabled":return "This account is disabled.";
    default:return "Unable to connect. Check your connection and try again.";
  }
}

export function googleMessage(error,linking=false){
  switch(error.code){
    case "auth/popup-closed-by-user":case "auth/cancelled-popup-request":
      return "Google sign-in was canceled. You can try again.";
    case "auth/popup-blocked":
      return "Allow pop-ups for this site and try Google again.";
    case "auth/account-exists-with-different-credential":
      return "Log in with your original method, then open Account and select Link Google.";
    case "auth/credential-already-in-use":case "auth/email-already-in-use":
      return "This Google account already belongs to another LearnMate account. Your plans are unchanged.";
    case "auth/provider-already-linked":
      return "Google is already linked to this account.";
    case "auth/network-request-failed":
      return "Check your internet connection and try Google again.";
    case "auth/user-disabled":case "auth/too-many-requests":return message(error);
    case "auth/unauthorized-domain":case "auth/operation-not-allowed":
      return "Google sign-in is unavailable on this site. Open the live LearnMate app or use email.";
    case "auth/web-storage-unsupported":case "auth/operation-not-supported-in-this-environment":
      return "Open LearnMate in your regular browser with site storage enabled.";
    default:return linking?"Could not link Google. Your plans are unchanged. Try again.":
      "Google sign-in could not finish. Try again in your regular browser or use email.";
  }
}

export function accounts({catalog,guest,reset,display,escape}) {
  const modal=$("#identity"), info=$("#sync");
  let api,connecting,user,queue,stop,plans=[],ready=false,importing=false,unreadable=false;
  const busy=()=>importing || queue?.busy();
  const candidates=()=>guestCandidates(catalog,guest().plans,plans);
  const status=state=>{
    info.textContent=notices[state==="ready"&&unreadable?"partial":state];
    info.dataset.state=state;
    $("#retry").hidden=!["failed","unavailable"].includes(state);
    $("#import").hidden=!ready || !candidates().length;
    $("#import").disabled=!!busy();
    if($("#logout")) $("#logout").disabled=!!busy() || !!modal.oncancel;
    if($("#desktop")) $("#desktop").disabled=!ready || !!busy() || !!modal.oncancel;
  };
  const remember=value=>{
    try {
      if(value) sessionStorage.setItem(hint,"1");
      else sessionStorage.removeItem(hint);
    } catch { /* The SDK may use an in-memory session. */ }
  };

  function listen() {
    stop?.();
    queue?.close();
    const uid=user.uid;
    ready=false;
    status("loading");
    const current=syncQueue({
      write:(item,ops)=>api.write(uid,item,ops),
      display(items){
        const first=!ready;
        ready=true;plans=items;
        display(items,first);
      },
      status
    });
    queue=current;
    stop=api.watch(uid,docs=>{
      if(queue!==current)return;
      if(!docs){current.receive(null);return;}
      const items=docs.map(d=>readPlan(catalog,d)).filter(Boolean);
      unreadable=items.length!==docs.length;
      current.receive(items);
    },()=>{
      if(queue===current) status(current.busy()?"failed":"unavailable");
    });
  }

  function session(next){
    if(!next && !user){remember(false);return;}
    stop?.();stop=null;
    queue?.close();queue=null;
    user=next;ready=false;plans=[];unreadable=false;
    remember(!!user);
    modal.close();
    $("#login").hidden=$("#signup").hidden=!!user;
    $("#account").hidden=$("#syncbar").hidden=!user;
    document.body.classList.toggle("signed-in",!!user);
    $("#storage").textContent=user?"Your plans sync across devices. Log out on shared devices.":
      "Guest plans stay in this browser. Log in to sync across devices.";
    reset(!!user);
    if(user)listen();
  }

  async function connect(){
    if(!connecting)connecting=import("./cloud.js").then(module=>{
      api=module;
      return new Promise(resolve=>{
        api.session(next=>{session(next);resolve();});
      });
    }).catch(error=>{connecting=null;throw error});
    return connecting;
  }

  function panel(title,content){
    modal.innerHTML='<div class="stack"><div class="between"><h2 id="identity-title">'+title+
      '</h2><button type="button" class="minor" id="dismiss">Close</button></div>'+content+
      '<p role="alert" class="issue" hidden></p></div>';
    $("#dismiss").onclick=()=>modal.close();
    if(!modal.open)modal.showModal();
  }
  modal.onclose=()=>{if(!modal.open)modal.replaceChildren()};
  const problem=text=>{
    const box=modal.querySelector(".issue[role=alert]:not(.google-help)");
    if(box){box.textContent=text;box.hidden=false;}
  };

  function prepareGoogle(uid=null){
    const button=$("#google"),label=button.querySelector("span"),title=label.textContent;
    const help=modal.querySelector(".google-help");
    const notify=text=>{help.textContent=text;help.hidden=!text;};
    // Prepare before the click so popup creation stays in the user's gesture.
    connect().then(()=>{
      if(button.isConnected && !modal.oncancel)button.disabled=false;
    }).catch(()=>notify("Could not load Google sign-in. Check your connection and reopen this window."));
    button.onclick=async ()=>{
      if(!navigator.onLine){notify("Connect to the internet and try again.");return;}
      const controls=[...modal.querySelectorAll("button,input")].filter(el=>!el.disabled);
      controls.forEach(el=>el.disabled=true);
      modal.oncancel=e=>e.preventDefault();
      modal.querySelectorAll(".issue[role=alert]").forEach(el=>el.hidden=true);
      notify("");
      label.textContent="Waiting for Google…";
      try{
        await api.google(uid);
        if(uid && user?.uid===uid)accountPanel();
      }catch(error){
        notify(googleMessage(error,!!uid));
      }finally{
        label.textContent=title;
        controls.forEach(el=>el.disabled=false);
        modal.oncancel=null;
        if($("#logout"))$("#logout").disabled=!!busy();
        if(button.isConnected)button.focus();
      }
    };
  }

  function form(mode,email=""){
    const signup=mode==="signup",recover=mode==="reset";
    const title=signup?"Sign up":recover?"Reset password":"Log in";
    panel(title,'<p class="muted">'+(recover?"Enter your account email to request a reset link.":
      "Access your study plans, notes and progress on any device.")+'</p>'+
      (recover?"":googleControl("Continue with Google")+'<div class="divider">or use email</div>')+
      '<form class="stack" id="credentials" novalidate>'+
      '<label>Email <b>*</b><input type="email" required autocomplete="username" maxlength="254" id="email" value="'+escape(email)+'">'+
      '<span class="issue" id="email-error"></span></label>'+
      (recover?"":'<label>Password <b>*</b><input id="password" type="password" required maxlength="256" autocomplete="'+(signup?'new-password':'current-password')+'"'+
      (signup?' placeholder="At least 8 characters"':'')+'><span class="issue" id="password-error"></span></label>')+
      (signup?'<label>Confirm password <b>*</b><input type="password" id="confirm" required maxlength="256" autocomplete="new-password"><span class="issue" id="confirm-error"></span></label>':'')+
      '<button class="primary" type="submit">'+(recover?'Send reset link':title)+'</button></form>'+
      '<div class="between"><button class="plain" id="switch">'+(signup||recover?'Back to login':'Create an account')+'</button>'+
      (!recover&&!signup?'<button class="plain" id="forgot">Forgot password?</button>':'')+'</div>');
    const address=$("#email"),password=$("#password"),again=$("#confirm");
    if(recover)address.focus();
    else prepareGoogle();
    $("#switch").onclick=()=>form(signup||recover?"login":"signup",address.value);
    if($("#forgot"))$("#forgot").onclick=()=>form("reset",address.value);
    for(const input of [address,password,again].filter(Boolean)){
      input.setAttribute("aria-label",input===address?"Email":input===again?"Confirm password":"Password");
      input.setAttribute("aria-describedby",input.id+"-error");
      input.oninput=()=>{$("#"+input.id+"-error").textContent="";input.removeAttribute("aria-invalid")};
    }
    $("#credentials").onsubmit=async event=>{
      event.preventDefault();
      const target=event.currentTarget;
      let first=null;
      function invalid(input,text){
        $("#"+input.id+"-error").textContent=text;
        input.setAttribute("aria-invalid","true");
        first??=input;
      }
      const email=address.value.trim();
      if(!email||!address.validity.valid)invalid(address,"Enter a valid email address.");
      if(password&&!password.value)invalid(password,"Enter your password.");
      else if(signup&&password.value.length<8)invalid(password,"Use at least 8 characters.");
      if(signup&&again.value!==password.value)invalid(again,"Passwords must match.");
      if(first){first.focus();return;}
      if(!navigator.onLine){problem("Connect to the internet and try again.");return;}
      const controls=modal.querySelectorAll("input,button");
      controls.forEach(b=>b.disabled=true);
      const submit=target.querySelector("button");
      const label=submit.textContent;
      submit.textContent=recover?"Sending…":signup?"Creating account…":"Logging in…";
      modal.querySelectorAll(".issue[role=alert]").forEach(el=>el.hidden=true);
      modal.oncancel=e=>e.preventDefault();
      try{
        await connect();
        if(!target.isConnected || user)return;
        if(recover){
          await api.reset(email);
          panel("Check your email","<p>If this email is registered, a reset link will arrive shortly. Check your spam folder too.</p>");
        } else await api[mode](email,password.value);
      }catch(error){problem(message(error));}
      finally{submit.textContent=label;controls.forEach(b=>b.disabled=false);modal.oncancel=null;}
    };
  }

  function chooseImport(){
    const items=candidates();
    if(!ready||!items.length||busy())return;
    panel("Import guest plans",
      '<p class="muted">Select your own plans from this browser. A copy will be saved to '+escape(user.email)+
      '. The guest originals will remain on this device.</p><div class="stack" id="choices">'+
      items.map((p,i)=>'<label><input type="checkbox" value="'+i+'">'+escape(p.name+' · '+p.project+' · '+Object.keys(p.done).length+' finished')+'</label>').join("")+
      '</div><button class="primary" id="copy">Copy selected plans</button>');
    $("#copy").onclick=async ()=>{
      const selected=Array.from(modal.querySelectorAll("input:checked"),el=>items[Number(el.value)]);
      if(!selected.length){problem("Select at least one plan.");return;}
      if(!navigator.onLine){problem("Connect to the internet before importing.");return;}
      importing=true;
      $("#copy").disabled=true;
      status("saving");
      try{
        await api.importPlans(user.uid,selected);
        modal.close();
      }catch{
        problem("Could not copy the plans. Your guest originals are safe. Try again.");
      }finally{
        importing=false;
        if($("#copy"))$("#copy").disabled=false;
        status("ready");
      }
    };
  }

  $("#login").onclick=()=>form("login");
  $("#signup").onclick=()=>form("signup");
  $("#login").hidden=$("#signup").hidden=false;
  $("#import").onclick=chooseImport;
  $("#retry").onclick=()=>queue?.busy()?queue.flush():listen();
  function desktopImport(){
    if(!ready || busy() || !user)return;
    const {uid,email}=user;
    panel("Import desktop plans",
      '<p class="muted">Choose the private JSON file made by LearnMate’s desktop exporter. Check that all profiles in this file belong to you.</p>'+
      '<p class="account-email">Destination · '+escape(email)+'</p>'+
      '<label>Desktop export<input type="file" id="desktop-file" accept=".json,application/json"></label>'+
      '<div id="summary" role="status"></div>'+
      '<button class="primary" id="transfer" disabled>Import plans</button>');
    const file=$("#desktop-file"),go=$("#transfer"),summary=$("#summary");
    let items=[];
    file.onchange=async ()=>{
      const selected=file.files[0];
      items=[];go.disabled=true;
      modal.querySelector(".issue").hidden=true;
      summary.textContent="";
      if(!selected)return;
      try{
        if(selected.size>2_000_000)throw new Error("Too large");
        const data=JSON.parse(await selected.text());
        if(!file.isConnected || selected!==file.files[0])return;
        items=desktopPlans(catalog,data);
        const stats=comparePlans(items,plans);
        const count=fn=>items.reduce((n,item)=>n+fn(item),0);
        summary.textContent=items.length+" plans · "+count(p=>p.desktop.weeks.reduce((n,w)=>n+w.topics.length,0))+
          " topics · "+count(p=>Object.keys(p.done).length)+" completed · "+
          count(p=>Object.keys(p.notes).length)+" lesson notes · "+
          count(p=>Number(!!p.desktop.resources))+" resource notes · "+
          count(p=>Number(!!p.desktop.revision))+" revision notes · "+
          count(p=>p.desktop.feedback.length)+" feedback entries. Existing cloud plans stay unchanged.";
        go.textContent=stats.missing?"Import "+stats.missing+" new plans":"Verify saved plans";
        go.disabled=false;
      }catch{problem("Choose a valid LearnMate desktop export with up to 50 plans and 2 MB of data.");}
    };
    go.onclick=async ()=>{
      if(!items.length || busy() || user?.uid!==uid || !ready)return;
      if(!navigator.onLine){problem("Connect to the internet before importing.");return;}
      importing=true;status("saving");
      go.disabled=file.disabled=$("#dismiss").disabled=true;
      modal.oncancel=e=>e.preventDefault();
      modal.querySelector(".issue").hidden=true;
      go.textContent="Checking saved plans…";
      try{
        const missing=guestCandidates(catalog,items,plans);
        if(missing.length)await api.importPlans(uid,missing);
        const remote=await api.readBack(uid);
        if(user?.uid!==uid || !go.isConnected)return;
        const stats=comparePlans(items,remote);
        if(stats.missing)throw new Error("Incomplete import");
        panel("Desktop plans verified",'<p>'+stats.matched+' of '+items.length+
          ' plans match the desktop export exactly. '+stats.different+' existing plans have different data and were kept unchanged.</p>'+
          '<p class="muted">Open My plans on any device using the same account.</p>');
      }catch{
        if(go.isConnected)problem("Could not verify all plans. Reconnect and retry. Existing plans will not be overwritten.");
        go.textContent="Retry import";
      }finally{
        importing=false;modal.oncancel=null;
        if(go.isConnected)go.disabled=file.disabled=$("#dismiss").disabled=false;
        if(user?.uid===uid)status(navigator.onLine?"ready":"offline");
      }
    };
  }

  function accountPanel(){
    const linked=api.hasGoogle();
    panel("Account",'<p class="account-email">'+escape(user.email)+'</p><p class="muted">'+
      escape(info.textContent)+'</p>'+
      (linked?'<div class="connected">'+googleIcon+'Google connected</div>':
        '<p class="muted">Link your own Google account to sign in to these plans. The Google account you choose will have access to your notes and progress.</p>'+
        googleControl("Link Google"))+
      '<button id="desktop">Import desktop plans</button><button id="logout">Log out</button>');
    if(!linked)prepareGoogle(user.uid);
    $("#desktop").onclick=desktopImport;
    $("#desktop").disabled=!ready || !!busy();
    $("#logout").disabled=!!busy();
    $("#logout").onclick=async ()=>{
      if(busy())return;
      try{await api.logout()}catch{problem("Log out failed. Please try again.");}
    };
  }
  $("#account").onclick=accountPanel;
  addEventListener("beforeunload",e=>{
    if(busy()){queue?.flush();e.preventDefault();e.returnValue=true;}
  });
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden&&queue?.busy())queue.flush();
  });
  addEventListener("offline",()=>{if(user)status("offline")});
  addEventListener("online",()=>{if(queue?.busy())queue.flush()});
  try{
    if(sessionStorage.getItem(hint)){
      // Do not expose or edit the guest workspace while the session is restoring.
      const workspace=$("#app"),header=$("header");
      workspace.hidden=true;
      header.inert=true;
      $("#storage").textContent="Restoring your session…";
      connect().then(()=>{
        if(!user)$("#storage").textContent="Guest plans stay in this browser. Log in to sync across devices.";
      }).catch(()=>{
        $("#storage").textContent="Account unavailable. Working as a guest. Log in to reconnect.";
      }).finally(()=>{workspace.hidden=false;header.inert=false;});
    }
  }catch{ /* Guest mode works without session storage. */ }
  return {signedIn:()=>!!user,save:(plan,delay)=>queue?.save(plan,delay)};
}
