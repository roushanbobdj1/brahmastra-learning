import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
const out=resolve(process.argv[2]||'.');
await mkdir(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const load=b=>String(b).trim().split('\n').map(JSON.parse);
const manual=load(await readFile(new URL('../../phase2-manual/drafts.jsonl',import.meta.url)));
for(const [lang,name] of [['en','english'],['hi','hindi']]){
 const {bank,generated}=await import('../../'+name+'/coverage/build.mjs');
 const root=new URL('../../'+name+'/',import.meta.url);
 async function snapshot(phase){
  const dir=new URL(phase+'/drafts/',root);
  const manifest=JSON.parse(await readFile(new URL('snapshot-manifest.json',dir),'utf8'));
  const rows=[];
  for(const f of manifest.shards){
   const gz=await readFile(new URL(f.file,dir)),raw=gunzipSync(gz);
   assert.equal(sha(gz),f.gzip_sha256);assert.equal(sha(raw),f.uncompressed_sha256);
   const part=load(raw);assert.equal(part.length,f.count);rows.push(...part);
  }
  return {rows,manifest};
 }
 const p2=await snapshot('phase2'),p3=await snapshot('phase3');
 const reserve=new Set(p3.manifest.reserve_ids);
 const rows=[...(bank||generated),...manual.filter(x=>x.language===lang),...p2.rows,...p3.rows].filter(r=>!reserve.has(r.id));
 assert.equal(rows.length,31000);assert.equal(new Set(rows.map(r=>r.id)).size,31000);
 await writeFile(resolve(out,lang+'-selected.jsonl'),rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
}
