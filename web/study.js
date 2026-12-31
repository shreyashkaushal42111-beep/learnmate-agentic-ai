// Learning content comes from the course export. Save state separately for each learner.
export const title = topic => topic.split(":")[0].trim();

export function lessons(catalog, plan) {
  const weeks = plan.desktop?.weeks ?? catalog.subjects[plan.subject].paths[plan.level][plan.project];
  return weeks.flatMap(w => w.topics.map((topic,index) => {
    const name = title(topic);
    const id=w.week+":"+(plan.desktop?index+1:name);
    const card=Object.hasOwn(catalog.lessons,name)?catalog.lessons[name]:{
      intro:topic.includes(":") ? topic.slice(topic.indexOf(":")+1).trim() : "Start by explaining "+topic+" in your own words. Ask the tutor for a worked example.",
      practice:w.hands_on_task || "Create an example and check the result.",
      question:"How would you explain "+name+" to a classmate?",
      answer:"Name the problem, show one example and explain how you would check the result."
    };
    return {id,week:w.week,topic,name,task:w.hands_on_task,...card};
  }));
}

export function dateKey(days=0, now=new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate()+days);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}

export function complete(plan, id, checked, now=new Date()) {
  if (checked) plan.done[id] ??= {stage:0, due:dateKey(1, now), completedAt:now.toISOString()};
  else delete plan.done[id];
}

export function weekProgress(rows, done){
  const weeks=new Map();
  for(const row of rows){
    const result=weeks.get(row.week) || {week:row.week,finished:0,total:0};
    result.total++;
    if(done[row.id])result.finished++;
    weeks.set(row.week,result);
  }
  return [...weeks.values()];
}

export function review(card, knew, intervals, now=new Date()) {
  if (!card?.due || card.due > dateKey(0,now)) return;
  card.stage = knew ? card.stage+1 : 0;
  card.due = intervals[card.stage] ? dateKey(intervals[card.stage],now) : null;
}

export function revise(catalog, plan, rows, mode) {
  const changed = new Set();
  for (const row of rows) {
    if (plan.done[row.id] || changed.has(row.week)) continue;
    const options=Object.hasOwn(catalog.changes,row.name)?catalog.changes[row.name]:{
      practice:row.practice+" Save a worked example for your project.",
      simpler:"Write one example first. "+row.question,
      challenge:row.practice+" Try a harder case and compare the results."
    };
    const task = Object.hasOwn(options,mode) && options[mode];
    if (!task) throw new Error("Unknown adjustment");
    plan.tasks[row.week] = task;
    changed.add(row.week);
  }
  if (changed.size) plan.history.unshift({date:dateKey(), mode, count:changed.size});
  plan.history=plan.history.slice(0,100);
  return changed.size;
}

export function adjustment(question) {
  if (/more practice|more projects|more hands[ -]on/i.test(question)) return "practice";
  if (/too hard|too fast|slower|simpler steps/i.test(question)) return "simpler";
  if (/too easy|too slow|more challeng|harder tasks/i.test(question)) return "challenge";
  return "";
}

function words(s) {
  const stop = new Set("a an the is i my it to in on of me and what with for explain how use tell can this do give why".split(" "));
  return new Set((s.toLowerCase().match(/[a-z0-9#+]+/g)||[]).filter(w=>!stop.has(w)));
}

export function answer(plan, rows, focus, question) {
  const next = rows.find(r=>!plan.done[r.id]);
  const count = rows.filter(r=>plan.done[r.id]).length;
  if (/progress|how many/i.test(question)) return "You've finished "+count+" of "+rows.length+" topics. "+(rows.length-count)+" remain.";
  if (/\bnext\b(?!\.js)|what should i study/i.test(question))
    return next ? next.name+" · Week "+next.week+"\n\n"+next.practice : "All topics are complete. Present your project and check your reviews.";
  if (/\bproject\b/i.test(question)) return plan.project+"\n\n"+(plan.tasks[focus.week] || focus.task);
  const terms = words(question);
  let best=0, current=focus;
  for (const row of rows) {
    const tags=words(row.topic), heading=words(row.name);
    let score=0;
    for (const w of terms) score+=heading.has(w) ? 4 : tags.has(w) ? 1 : 0;
    if (score>best) {best=score; current=row;}
  }
  if (!best && !/explain|stuck|topic|this|practice|example|exercise|lesson|quiz|review/i.test(question))
    return "I couldn't match that to a lesson. Try a topic from your plan, or ask what to study next.";
  return current.name+" · Week "+current.week+"\n\n"+(/quiz|review/i.test(question)
    ? current.question+"\n\nCheck your answer on the lesson card."
    : current.intro+"\n\nTry it: "+current.practice);
}
