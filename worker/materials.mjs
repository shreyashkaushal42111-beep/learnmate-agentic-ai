// Resolve an index position against our own public catalogue. Clients can never
// supply an outbound URL. Only the public syllabus PDFs in the catalogue qualify.
const directory="https://shreyashkaushal42111-beep.github.io/learnmate-agentic-ai/india/";
const maxPdf=12*1024*1024;

export function syllabusURL(data,id,slot){
  const record=data?.[id],row=record?.syllabus?.[slot];
  if(!Array.isArray(row)||typeof row[1]!=="string")return null;
  try{
    const url=new URL(row[1]);
    const base=record.host.replace(/^www\./,"");
    if(!/^(?:[a-z0-9-]+\.)+(?:ac\.in|edu\.in|gov\.in|res\.in|edu)$/.test(base))return null;
    if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash||
      !(url.hostname===base||url.hostname.endsWith("."+base))||
      !url.pathname.toLowerCase().endsWith(".pdf")||/token|signature|login|logout|session|register|delete/i.test(url.href))return null;
    return url.href;
  }catch{return null;}
}

export async function publicSyllabus(body,headers,download=fetch){
  const reject=status=>new Response(null,{status,headers});
  const {id,slot}=body;
  if(Object.keys(body).length!==2||typeof id!=="string"||!/^U-\d{4,6}$/.test(id)||
    !Number.isInteger(slot)||slot<0||slot>4999)return reject(400);
  try{
    // Manual redirects work on the pinned Worker runtime. Reject every non-2xx
    // response and never fetch a second location, including on the catalogue.
    const source=await download(directory+id.slice(-2)+".json",{redirect:"manual",signal:AbortSignal.timeout(7000)});
    if(!source.ok)return reject(503);
    const href=syllabusURL(await source.json(),id,slot);
    if(!href)return reject(404);
    const pdf=await download(href,{redirect:"manual",signal:AbortSignal.timeout(18000),
      headers:{Accept:"application/pdf","User-Agent":"LearnMate/1.0 (public syllabus reader)"}});
    if(!pdf.ok||!pdf.body)return reject(502);
    if(Number(pdf.headers.get("Content-Length"))>maxPdf){await pdf.body.cancel();return reject(413);}
    const reader=pdf.body.getReader();
    const chunks=[];
    let length=0;
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      length+=value.byteLength;
      if(length>maxPdf){await reader.cancel();return reject(413);}
      chunks.push(value);
    }
    const blob=new Blob(chunks,{type:"application/pdf"});
    if(await blob.slice(0,5).text()!=="%PDF-")return reject(415);
    return new Response(blob,{headers:{...headers,"Content-Type":"application/pdf","Content-Disposition":"attachment",
      "Content-Security-Policy":"default-src 'none'; sandbox","X-Source-URL":encodeURIComponent(href),
      "Access-Control-Expose-Headers":"X-Source-URL"}});
  }catch{return reject(502);}
}
