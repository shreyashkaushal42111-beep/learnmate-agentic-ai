// A plan is one private document. Treat a lesson ID (which may contain dots)
// as a single field name, so edits to different lessons can coexist.
import {lessons} from "./study.js";

const map = x => x && typeof x === "object" && !Array.isArray(x);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const day = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

const text=(v,n)=>typeof v==="string" && v.length<=n;
const fields=(o,names)=>map(o) && Object.keys(o).every(k=>names.includes(k));
const timestamp=v=>v===null || text(v,64);

function validDesktop(d){
  if(!fields(d,["title","resources","revision","feedback","profileLevel","savedAt","weeks"])
      || !text(d.title,256) || !text(d.resources,8000) || !text(d.revision,8000)
      || !text(d.profileLevel,40) || !timestamp(d.savedAt)
      || !Array.isArray(d.feedback) || d.feedback.length>100
      || !d.feedback.every(f=>fields(f,["text","date"]) && text(f.text,4000) && timestamp(f.date))
      || !Array.isArray(d.weeks) || !d.weeks.length || d.weeks.length>8)return false;
  let count=0;
  return d.weeks.every((w,i)=>{
    if(!fields(w,["week","theme","topics","hands_on_task","estimated_hours"]) || w.week!==i+1
        || !text(w.theme,512) || !text(w.hands_on_task,4000)
        || (w.estimated_hours!==null && !Number.isFinite(w.estimated_hours))
        || !Array.isArray(w.topics) || !w.topics.length)return false;
    count+=w.topics.length;
    return count<=140 && w.topics.every(t=>text(t,1000) && t.trim());
  });
}

export function readPlan(catalog, source) {
  if (!map(source)) return null;
  const {id,name,subject,level,project,minutes,done,tasks,notes,history}=source;
  if (typeof id!=="string" || !/^[a-f0-9-]{36}$/.test(id)
      || typeof name!=="string" || name.length>50 || typeof subject!=="string"
      || typeof level!=="string" || typeof project!=="string"
      || !subject.trim() || subject.length>80
      || !["beginner","intermediate","advanced"].includes(level)
      || (!Object.hasOwn(source,"desktop") && (!Object.hasOwn(catalog.subjects,subject)
          || !Object.hasOwn(catalog.subjects[subject].paths,level)))
      || (Object.hasOwn(source,"desktop") ? !validDesktop(source.desktop) || project.length>512
        : !Object.hasOwn(catalog.subjects[subject].paths[level],project))
      || !Number.isInteger(minutes) || !Object.hasOwn(catalog.times,minutes)
      || ![done,tasks,notes].every(map) || !Array.isArray(history)) return null;
  const plan={id,name,subject,level,project,minutes,done,tasks,notes,history:history.slice(0,100)};
  if(source.desktop)plan.desktop=source.desktop;
  const ids=new Set(lessons(catalog,plan).map(row=>row.id));
  for(const [key,card] of Object.entries(done)){
    if(!ids.has(key) || !fields(card,["stage","due","completedAt"])
      || ("completedAt" in card && !timestamp(card.completedAt)) || !Number.isInteger(card.stage) || card.stage<0
      || card.stage>catalog.intervals.length || !(card.due===null || day(card.due))) return null;
  }
  if(Object.entries(notes).some(([key,text])=>!ids.has(key)||typeof text!=="string"||text.length>4000))return null;
  if(Object.entries(tasks).some(([key,text])=>!(/^[1-8]$/.test(key))||typeof text!=="string"))return null;
  if(plan.history.some(h=>!map(h)||!day(h.date)||!["practice","simpler","challenge"].includes(h.mode)
    ||!Number.isInteger(h.count)||h.count<1||h.count>8))return null;
  return plan;
}

// Firestore may return map keys in a different order. Arrays must retain their order.
function identical(a,b){
  if(a===b)return true;
  if(Array.isArray(a))return Array.isArray(b) && a.length===b.length && a.every((v,i)=>identical(v,b[i]));
  return map(a) && map(b) && Object.keys(a).length===Object.keys(b).length &&
    Object.keys(a).every(k=>Object.hasOwn(b,k) && identical(a[k],b[k]));
}

export function desktopPlans(catalog,data){
  if(data?.format!=="learnmate.desktop.v1" || !Array.isArray(data.plans) || !data.plans.length ||
    data.plans.length>50)throw new Error("Invalid desktop export");
  const seen=new Set();
  return data.plans.map(item=>{
    const plan=readPlan(catalog,item);
    if(!plan?.desktop || !identical(item,plan) || seen.has(plan.id) ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(plan.id) ||
        Object.keys(plan.tasks).length || plan.history.length)throw new Error("Invalid or duplicate desktop plan");
    seen.add(plan.id);
    return plan;
  });
}

export function comparePlans(items,remote){
  const saved=new Map(remote.map(p=>[p.id,p]));
  const result={matched:0,missing:0,different:0};
  for(const item of items){
    const record=saved.get(item.id);
    if(!record){result.missing++;continue;}
    const {updatedAt,...body}=record;
    if(identical(item,body))result.matched++;
    else result.different++;
  }
  return result;
}

export function changes(before,after) {
  const edits=[];
  for (const field of ["minutes","history"]) {
    if(!same(before[field],after[field])) edits.push([[field],after[field]]);
  }
  for(const field of ["done","notes","tasks"]) {
    const keys=new Set([...Object.keys(before[field]),...Object.keys(after[field])]);
    for(const key of keys) {
      const a=before[field][key],b=after[field][key];
      if(field==="done" && a && b && a.stage===b.stage && a.due===b.due)continue;
      if(!same(a,b)) edits.push([[field,key],b]);
    }
  }
  return edits;
}

export function guestCandidates(catalog,local,remote) {
  const seen=new Set(remote.map(p=>p.id));
  const list=[];
  for(const source of local) {
    const plan=readPlan(catalog,source);
    if(!plan || seen.has(plan.id)) continue;
    list.push(plan);
    seen.add(plan.id);
  }
  return list;
}

// Keep one acknowledged baseline per plan. While a write is in flight, retain
// incoming snapshots and compare the next edit with the value actually sent.
export function syncQueue({write,display,status}) {
  const saved=new Map(), dirty=new Map();
  let sending=false, pending=null, timer, failed=false, closed=false;

  function receive(items) {
    if(closed)return;
    if(items===null){ status("offline");return; }
    if(sending || dirty.size){pending=items;return;}
    saved.clear();
    for(const item of items)saved.set(item.id,structuredClone(item));
    display(items);
    status("ready");
  }

  async function flush() {
    clearTimeout(timer);
    if(closed || sending)return;
    failed=false;
    sending=true;
    try {
      while(dirty.size && !closed) {
        const [id,item]=dirty.entries().next().value;
        const before=saved.get(id);
        const ops=before?changes(before,item):null;
        if(!ops || ops.length) {
          pending=null;
          await write(item,ops);
        }
        saved.set(id,item);
        if(dirty.get(id)===item)dirty.delete(id);
      }
    } catch {
      failed=true;
      if(!closed)status("failed");
    } finally {
      sending=false;
    }
    if(closed || failed)return;
    if(pending) {
      const items=pending;
      pending=null;
      receive(items);
    } else status("ready");
  }

  function save(plan,delay=false) {
    if(closed || !plan)return;
    const before=saved.get(plan.id);
    if(!dirty.has(plan.id) && before && !changes(before,plan).length)return;
    dirty.set(plan.id,structuredClone(plan));
    clearTimeout(timer);
    status("saving");
    if(delay)timer=setTimeout(flush,500);
    else flush();
  }

  return {save,receive,flush,busy:()=>!!dirty.size||sending,
    close(){closed=true;clearTimeout(timer);dirty.clear();saved.clear();pending=null;}};
}
