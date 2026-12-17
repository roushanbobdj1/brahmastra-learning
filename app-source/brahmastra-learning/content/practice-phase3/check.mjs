import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
const sha=x=>createHash('sha256').update(x).digest('hex');
const lang=process.argv[2],name=lang==='en'?'english':'hindi';
assert(['en','hi'].includes(lang));
const {bank,generated,topics,levels}=await import('../'+name+'/coverage/build.mjs');
const base=bank||generated, manual=(await readFile(new URL('../phase2-manual/drafts.jsonl',import.meta.url),'utf8')).trim().split('\n').map(JSON.parse).filter(r=>r.language===lang);
const root=new URL('../'+name+'/',import.meta.url);
const readPhase=async (phase,arg)=>{
 if(arg)return (await readFile(resolve(arg),'utf8')).trim().split('\n').map(JSON.parse);
 const dir=new URL(phase+'/drafts/',root),m=JSON.parse(await readFile(new URL('snapshot-manifest.json',dir),'utf8'));
 let rows=[];
 for(const s of m.shards){
  const compressed=await readFile(new URL(s.file,dir)),raw=gunzipSync(compressed);
  assert.equal(sha(compressed),s.gzip_sha256);
  assert.equal(sha(raw),s.uncompressed_sha256);
  const part=raw.toString().trim().split('\n').map(JSON.parse);
  assert.equal(part.length,s.count);rows.push(...part);
 }
 return rows;
};
const prior=[...base,...manual,...await readPhase('phase2',process.argv[3])],fresh=await readPhase('phase3',process.argv[4]);
const target=l=>[40,50,60,70,90][Math.floor((l-1)/100)];
const attempt=l=>[10,10,15,15,20][Math.floor((l-1)/100)];
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[0-9०-९]+/gu,'#').replace(/[\p{P}\p{S}\s]+/gu,' ').trim();
const formats=['mcq','fill','find_mistake','correction','arrangement','vocabulary','matching','transformation','reading','sentence_creation'];
const prevByLevel=Array.from({length:501},()=>[]),newByLevel=Array.from({length:501},()=>[]),ids=new Set(),prompts=new Set(),ops=new Set(),issues=[];
const sorted=x=>JSON.stringify([...x].sort());
for(const [list,buckets] of [[prior,prevByLevel],[fresh,newByLevel]])for(const r of list){
 const {id,question:q,solution:s,level_number:l}=r;
 try{
  assert(Number.isInteger(l)&&l>=1&&l<=500);assert.equal(r.language,lang);assert.equal(q.language,lang);
  assert(!ids.has(id),'duplicate ID');ids.add(id);
  const key=norm(q.prompt+' '+(q.passage||''));assert(!prompts.has(key),'duplicate normalized prompt');prompts.add(key);
  if(list===fresh){
   assert.equal(r.reviewed,false);assert.equal(r.review_status,'pending_independent_editorial_review');assert.equal(r.difficulty,l);
   assert(!ops.has(r.provenance.construction),'duplicate new operation');ops.add(r.provenance.construction);
   assert(formats.includes(q.format));assert.equal(q.type,s.type);assert(q.prompt.trim().length>=12&&q.prompt.trim().length<=1000);
   const scope=levels.slice(levels[l-1].reviewFrom-1,l).map(x=>topics[x.topic].topic);
   assert(scope.includes(q.skill),'scope '+q.skill);
   for(const k of ['skill','explanation','rule','rule_usage','method','common_mistake','trick','note'])assert(typeof q[k]==='string'&&q[k].trim().length>=3,k);
   assert(q.examples.length===2&&q.examples.every(x=>typeof x==='string'&&x.trim().length>=5)&&q.examples[0]!==q.examples[1],'examples');
   if(q.format==='reading')assert(q.passage.trim().length>=30);
   if(q.type==='mcq'){assert(q.options.length===4&&new Set(q.options.map(x=>x.trim().toLowerCase())).size===4&&q.options.includes(s.value),'MCQ');}
   else if(q.type==='fill'){assert(s.variants.includes(s.value)&&s.variants.every(x=>typeof x==='string'&&x.trim())&&!('options' in q),'fill');}
   else if(q.type==='arrangement'){assert(q.tiles.length>=3&&sorted(q.tiles)===sorted(s.value),'arrangement');}
   else if(q.type==='matching'){assert(q.left.length>=3&&q.left.length<=6&&new Set(q.left).size===q.left.length&&new Set(q.right).size===q.right.length&&sorted(q.left)===sorted(Object.keys(s.value))&&sorted(q.right)===sorted(Object.values(s.value)),'matching');}
   else assert.fail('type');
  }
  buckets[l].push(r);
 }catch(e){issues.push({id,l,issue:e.message});}
}
if(issues.length){console.log(JSON.stringify({issues:issues.slice(0,30),total:issues.length}));throw Error('validation failure');}
const reserve=[],perLevel=[],totals={};
for(let l=1;l<=500;l++){
 const old=prevByLevel[l],newRows=newByLevel[l],selected=[...old.slice(0,target(l)),...newRows];
 assert.equal(selected.length,target(l),'level '+l);
 assert.equal(newRows.length,Math.max(0,target(l)-old.length));
 reserve.push(...old.slice(target(l)).map(r=>r.id));
 const counts=Object.fromEntries(formats.map(f=>[f,selected.filter(r=>r.question.format===f).length]));
 assert(Object.values(counts).every(n=>n>0),'format missing '+l);
 perLevel.push({level:l,existing:old.length,new:newRows.length,reserve:Math.max(0,old.length-target(l)),target:target(l),recommended_attempt_size:attempt(l),formats:counts});
 totals[target(l)]=(totals[target(l)]||0)+selected.length;
}
assert.equal(Object.values(totals).reduce((a,b)=>a+b,0),31000);
const report={language:lang,prior:prior.length,new_drafts:fresh.length,reserve:reserve.length,selected:31000,levels:500,normalized_unique:prompts.size,structural_checks:fresh.length,scope_checks:fresh.length,near_similarity_flagged:fresh.filter(r=>r.provenance.near_similarity_flag).length,reviewed:0,published:0,totals,per_level:perLevel,reserve_ids:reserve};
if(process.argv[5]){
 const out=resolve(process.argv[5]);await mkdir(out,{recursive:true});
 const shards=[];
 for(let i=0;i<fresh.length;i+=500){
  const rows=fresh.slice(i,i+500),raw=Buffer.from(rows.map(r=>JSON.stringify(r)).join('\n')+'\n'),compressed=gzipSync(raw,{level:9});
  assert.deepEqual(gunzipSync(compressed),raw);
  const file='batch-'+String(i/500+1).padStart(2,'0')+'.jsonl.gz';
  await writeFile(resolve(out,file),compressed);
  shards.push({file,count:rows.length,start_level:rows[0].level_number,end_level:rows.at(-1).level_number,uncompressed_sha256:sha(raw),gzip_sha256:sha(compressed)});
 }
 await writeFile(resolve(out,'snapshot-manifest.json'),JSON.stringify({...report,shards},null,2)+'\n');
}
console.log(JSON.stringify({...report,per_level:undefined,reserve_ids:undefined}));
