import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {answer, lessons, complete, review, revise, adjustment} from "../_site/study.js";
import {planPDF} from "../_site/pdf.js";

const site = new URL("../_site/",import.meta.url);
const catalog=JSON.parse(fs.readFileSync(new URL("catalog.json",site)));
const create=(subject,level,project)=>({
  name:"Private name", subject,level,project,minutes:30,done:{},tasks:{},notes:{},history:[]
});

test("Only the browser app and public data are published",()=>{
  assert.deepEqual(fs.readdirSync(site).sort(),["app.css","app.js","book.svg","catalog.json","index.html","logo.svg","pdf.js","study.js"]);
  assert.equal(Object.keys(catalog.lessons).length,140);
  assert.deepEqual(catalog.times["30"],[10,15,5]);
});

test("Each project covers all eight weeks and exports a plan",()=>{
  let count=0;
  for (const [domain,subject] of Object.entries(catalog.subjects)) {
    assert.equal(subject.scores["000"],"beginner");
    assert.equal(subject.scores["222"],"advanced");
    for (const [level,paths] of Object.entries(subject.paths)) {
      for(const project of Object.keys(paths)) {
        const plan=create(domain,level,project);
        const rows=lessons(catalog,plan);
        assert.equal(new Set(rows.map(r=>r.week)).size,8);
        assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
        assert.ok(rows.every(r=>r.practice && r.answer && r.question && r.intro));
        const pdf=planPDF(plan,rows);
        assert.ok(pdf.startsWith("%PDF-1.4"));
        assert.ok(pdf.includes("Week 8"));
        assert.equal(pdf.indexOf("xref"),Number(pdf.split("startxref\n")[1].split("\n")[0]));
        assert.ok(!pdf.includes(plan.name));
        count++;
      }
    }
  }
  assert.equal(count,30);
});

test("Notes survive undo and a due card advances at most once per day",()=>{
  const plan=create("Frontend Development","beginner","Personal portfolio website");
  const id=lessons(catalog,plan)[0].id;
  const day=n=>new Date(2026,0,n,9,30);
  plan.notes[id]="Example";
  complete(plan,id,true,day(1));
  assert.equal(plan.done[id].due,"2026-01-02");
  for(const n of [2,2])review(plan.done[id],true,catalog.intervals,day(n));
  assert.equal(plan.done[id].due,"2026-01-05");
  review(plan.done[id],false,catalog.intervals,day(5));
  assert.equal(plan.done[id].due,"2026-01-06");
  complete(plan,id,false);
  assert.equal(plan.done[id],undefined);
  assert.equal(plan.notes[id],"Example");
});

test("Ask about a lesson, apply feedback only to remaining weeks and resume",()=>{
  const plan=create("Frontend Development","beginner","Personal portfolio website");
  const rows=lessons(catalog,plan);
  complete(plan,rows[0].id,true);
  assert.match(answer(plan,rows,rows[0],"What's next?"),/CSS3 Basics/);
  assert.match(answer(plan,rows,rows[0],"Tell me about responsive design"),/Responsive Design/);
  assert.equal(revise(catalog,plan,rows,adjustment("I want more practice")),7);
  assert.equal(plan.tasks[1],undefined);
  assert.ok(plan.tasks[2].includes(rows[1].practice));
  assert.equal(plan.history.length,1);
  assert.deepEqual(lessons(catalog,JSON.parse(JSON.stringify(plan))),rows);
});
