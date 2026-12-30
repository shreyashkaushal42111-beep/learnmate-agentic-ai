// Only the timer deadline and remaining time stay in this browser tab.
// Use wall time so a backgrounded phone never loses seconds to throttling.
export function remainingTime(clock, now) {
  return Math.max(0, clock.until ? clock.until - now : clock.left);
}

export function mountTimer(root, id, minutes) {
  const key = "learnmate.focus." + id;
  const total = minutes * 60000;
  let clock = {total,left:total,until:0};
  try {
    const prior = JSON.parse(sessionStorage.getItem(key));
    if (prior?.total === total && Number.isFinite(prior.left) && Number.isFinite(prior.until)) clock = prior;
  } catch { /* Storage is optional. */ }
  const save = () => {try {sessionStorage.setItem(key,JSON.stringify(clock));} catch {}};
  root.innerHTML = `<div class="session-clock">
    <div class="time-copy"><strong>Focus timer</strong><span role="timer"></span></div>
    <button type="button" class="play"></button>
    <button type="button" title="Reset timer" aria-label="Reset timer" class="restart">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2" aria-hidden="true">
        <path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>
      </svg>
    </button>
    <progress aria-label="Session elapsed" max="${total}" value="0"></progress>
  </div>`;
  const label=root.querySelector("strong"), digits=root.querySelector("[role=timer]");
  const toggle=root.querySelector(".play"), reset=root.querySelector(".restart");
  const bar=root.querySelector("progress");
  let tick;
  function draw(){
    clearTimeout(tick);
    if(!root.isConnected)return;
    const ms=Math.min(total,remainingTime(clock,Date.now()));
    const seconds=Math.ceil(ms/1000);
    if(!ms && clock.until){clock.until=0;clock.left=0;save();}
    const action=clock.until?"Pause":!ms?"Restart":ms===total?"Start":"Resume";
    if(toggle.textContent!==action){
      toggle.textContent=action;
      toggle.setAttribute("aria-label",action+" focus timer");
      label.textContent=ms?"Focus timer":"Session complete";
      reset.disabled=ms===total&&!clock.until;
    }
    bar.value=total-ms;
    digits.textContent=[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,"0")).join(":");
    if(clock.until)tick=setTimeout(draw, ms%1000+15);
  }
  toggle.onclick=()=>{
    const now=Date.now();
    if(clock.until){
      clock.left=remainingTime(clock,now);
      clock.until=0;
    }else{
      clock.until=now+(clock.left||total);
    }
    save();draw();
  };
  reset.onclick=()=>{clock={total,left:total,until:0};save();draw();};
  draw();
  return ()=>clearTimeout(tick);
}

export default function focusComponent({parentElement,data}){
  const root=parentElement.querySelector(".timer-mount");
  return mountTimer(root,data.id,data.minutes);
}
