import {readPlan,guestCandidates,syncQueue} from "./sync.js";

const $=s=>document.querySelector(s);
const modal=$("#identity"), info=$("#sync");
const hint="learnmate.signed-in";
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

export function accounts({catalog,guest,reset,display,escape}) {
  let api,connecting,user,queue,stop,plans=[],ready=false,importing=false,unreadable=false;
  const busy=()=>importing || queue?.busy();
  const candidates=()=>guestCandidates(catalog,guest().plans,plans);
  const status=state=>{
    info.textContent=notices[state==="ready"&&unreadable?"partial":state];
    info.dataset.state=state;
    $("#retry").hidden=!["failed","unavailable"].includes(state);
    $("#import").hidden=!ready || !candidates().length;
    $("#import").disabled=!!busy();
    if($("#logout")) $("#logout").disabled=!!busy();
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
    const box=modal.querySelector(".issue");
    if(box){box.textContent=text;box.hidden=false;}
  };

  function form(mode,email=""){
    const signup=mode==="signup",recover=mode==="reset";
    const title=signup?"Sign up":recover?"Reset password":"Log in";
    panel(title,'<p class="muted">'+(recover?"Enter your account email to request a reset link.":
      "Access your study plans, notes and progress on any device.")+'</p>'+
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
    address.focus();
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
      modal.querySelector(".issue[role=alert]").hidden=true;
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
  $("#account").onclick=()=>{
    panel("Account",'<p class="account-email">'+escape(user.email)+'</p><p class="muted">'+
      escape(info.textContent)+'</p><button id="logout">Log out</button>');
    $("#logout").disabled=!!busy();
    $("#logout").onclick=async ()=>{
      if(busy())return;
      try{await api.logout()}catch{problem("Log out failed. Please try again.");}
    };
  };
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
