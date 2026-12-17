import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[0-9०-९]+/gu,'#').replace(/[\p{P}\p{S}\s]+/gu,' ').trim();
const clean=s=>s.replace(/\s+/g,' ').trim().replace(/\s+([।!?;:,])/g,'$1').replace(/“\s+/g,'“').replace(/\s+”/g,'”');
export function finalize(rows){
 for(const r of rows){
  if(!r.provenance?.paired)continue;
  const q=r.question,raw=q.method.match(/नियम लगाकर पूरा उत्तर और उसका अर्थ जाँचें: “(पहला उदाहरण: .*?)”।$/)?.[1];
  if(!raw)continue;
  const m=raw.match(/^पहला उदाहरण: (.*?) दूसरा उदाहरण: (.*?) क्रम से सही पद हैं\s*(.*?)\s*\/\s*(.*?)।$/);
  if(!m)throw Error('Unparsed paired answer '+r.id);
  const [,first,second,a,b]=m,full1=clean(first.replace('____',()=>a)),full2=clean(second.replace('____',()=>b));
  const full=full1+' '+full2;
  q.method=q.method.replace(raw,()=>full);
  if(q.format==='sentence_creation'){
    q.prompt='दोनों रिक्त स्थान भरकर पहले और दूसरे उदाहरण का पूरा सही रूप क्रम से लिखें: पहला: '+first+' दूसरा: '+second;
    r.solution={type:'fill',value:full,variants:[full,full1+' / '+full2]};
    q.explanation='निर्देश के अनुसार पूरे उदाहरण: “'+full+'”। '+q.note;
    r.id='phase2-hi-'+createHash('sha256').update(norm(q.prompt+' '+(q.passage||''))).digest('hex').slice(0,24);
  }else if(q.format==='transformation'||q.format==='reading'||q.format==='arrangement'){
    q.explanation=q.explanation.replace(raw,()=>full);
  }
 }
 return rows;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const file=resolve(process.argv[2]),rows=(await readFile(file,'utf8')).trim().split('\n').map(JSON.parse);
 finalize(rows);
 await writeFile(file,rows.map(x=>JSON.stringify(x)).join('\n')+'\n');
}
