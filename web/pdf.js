// Text-based PDF using the standard Helvetica fonts. Only the public curriculum
// and completion markers are exported. Personal notes are excluded from the PDF.
export function planPDF(plan, rows) {
  const plain = value => String(value).normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[–—]/g,"-").replace(/[’‘]/g,"'").replace(/[^\x20-\x7e]/g,"");
  const esc = s => plain(s).replace(/[()\\]/g, "\\$&");
  const pages=[];
  let body="", y=0;
  function text(value, size=11, bold=false, shade="0.12 0.22 0.23", x=48) {
    body+="BT "+shade+" rg /F"+(bold ? 2 : 1)+" "+size+" Tf "+x+" "+y+" Td ("+esc(value)+") Tj ET\n";
    y-=size+5;
  }
  function page() {
    if(body) pages.push(body);
    body="";y=788;
    text("LEARNMATE   /   STUDY PLAN                                           "+(pages.length+1),10,true,"0.06 0.37 0.3");
    y-=9;
    text(plan.subject,22,true);
    text(plan.level.toUpperCase()+"    /    "+plan.minutes+" min per topic    /    "+rows.filter(r=>plan.done[r.id]).length+" of "+rows.length+" complete",11);
    y-=10;
    text("Project: "+plan.project,11,true);
    y-=15;
  }
  function wrap(value) {
    const lines=[""];
    for (const word of plain(value).split(/\s+/)) {
      if (lines.at(-1).length + word.length >= 78) lines.push("");
      lines[lines.length-1] += (lines.at(-1) ? " " : "")+word;
    }
    return lines;
  }
  page();
  for(const week of new Set(rows.map(r=>r.week))) {
    const items=rows.filter(r=>r.week===week);
    const topics=items.flatMap(r=>wrap((plan.done[r.id]?"[x] ":"[ ] ")+r.topic));
    const task=wrap(plan.tasks[week] || items[0].task);
    if (y-48-(topics.length+task.length)*16<45) page();
    text("Week "+week,13,true,"0.06 0.37 0.3");
    for(const line of topics) text(line,11,false,undefined,58);
    y-=2;
    for(const line of task) text(line,10,false,"0.25 0.34 0.35",58);
    y-=16;
  }
  pages.push(body);
  const objs=["<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count "+pages.length+" /Kids ["+pages.map((_,i)=>(5+i*2)+" 0 R").join(" ")+"] >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"];
  pages.forEach((stream,i)=>{
    objs.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+(6+i*2)+" 0 R >>");
    objs.push("<< /Length "+stream.length+" >>\nstream\n"+stream+"endstream");
  });
  let pdf="%PDF-1.4\n", table="0000000000 65535 f \n";
  objs.forEach((obj,i)=>{
    table+=String(pdf.length).padStart(10,"0")+" 00000 n \n";
    pdf+=(i+1)+" 0 obj\n"+obj+"\nendobj\n";
  });
  return pdf+"xref\n0 "+(objs.length+1)+"\n"+table+"trailer\n<< /Size "+(objs.length+1)+" /Root 1 0 R >>\nstartxref\n"+pdf.length+"\n%%EOF\n";
}
