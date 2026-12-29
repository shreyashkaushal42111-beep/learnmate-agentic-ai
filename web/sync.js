// A plan is one private document. Treat a lesson ID (which may contain dots)
// as a single field name, so edits to different lessons can coexist.
import {lessons} from "./study.js";

const map = x => x && typeof x === "object" && !Array.isArray(x);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const day = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

export function readPlan(catalog, source) {
  if (!map(source)) return null;
  const {id,name,subject,level,project,minutes,done,tasks,notes,history}=source;
  if (typeof id!=="string" || !/^[a-f0-9-]{36}$/.test(id)
      || typeof name!=="string" || name.length>50 || typeof subject!=="string"
      || typeof level!=="string" || typeof project!=="string"
      || !Object.hasOwn(catalog.subjects,subject)
      || !Object.hasOwn(catalog.subjects[subject].paths,level)
      || !Object.hasOwn(catalog.subjects[subject].paths[level],project)
      || !Number.isInteger(minutes) || !Object.hasOwn(catalog.times,minutes)
      || ![done,tasks,notes].every(map) || !Array.isArray(history)) return null;
  const plan={id,name,subject,level,project,minutes,done,tasks,notes,history:history.slice(0,100)};
  const ids=new Set(lessons(catalog,plan).map(row=>row.id));
  for(const [key,card] of Object.entries(done)){
    if(!ids.has(key) || !map(card) || !Number.isInteger(card.stage) || card.stage<0
      || card.stage>catalog.intervals.length || !(card.due===null || day(card.due))) return null;
  }
  if(Object.entries(notes).some(([key,text])=>!ids.has(key)||typeof text!=="string"||text.length>4000))return null;
  if(Object.entries(tasks).some(([key,text])=>!(/^[1-8]$/.test(key))||typeof text!=="string"))return null;
  if(plan.history.some(h=>!map(h)||!day(h.date)||!["practice","simpler","challenge"].includes(h.mode)
    ||!Number.isInteger(h.count)||h.count<1||h.count>8))return null;
  return plan;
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
