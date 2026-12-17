import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const input=resolve(process.argv[2]);const out=resolve(process.argv[3]||'content/english/phase2/drafts');
const rows=(await readFile(resolve(input,'drafts.jsonl'),'utf8')).trim().split('\n');
assert.equal(rows.length,12950);
const manifest=JSON.parse(await readFile(resolve(input,'manifest.json'),'utf8'));
await mkdir(out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const shards=[];
for(let i=0;i<rows.length;i+=500){
 const chunk=rows.slice(i,i+500);const raw=Buffer.from(chunk.join('\n')+'\n');
 const compressed=gzipSync(raw,{level:9});assert.deepEqual(gunzipSync(compressed),raw);
 const file='batch-'+String(i/500+1).padStart(2,'0')+'.jsonl.gz';
 await writeFile(resolve(out,file),compressed);
 shards.push({file,count:chunk.length,start_level:JSON.parse(chunk[0]).level_number,end_level:JSON.parse(chunk.at(-1)).level_number,uncompressed_sha256:sha(raw),gzip_sha256:sha(compressed)});
}
const {levels,...summary}=manifest;
await writeFile(resolve(out,'snapshot-manifest.json'),JSON.stringify({...summary,shards},null,2)+'\n');
console.log(JSON.stringify({shards:shards.length,records:rows.length}));
