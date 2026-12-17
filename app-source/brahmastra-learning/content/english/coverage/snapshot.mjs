import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {generated,manifest} from './build.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const out=new URL('./drafts/',import.meta.url);const check=process.argv.includes('--check');
if(!check)await mkdir(out,{recursive:true});
const shards=[];
for(let i=0;i<generated.length;i+=500){
 const rows=generated.slice(i,i+500);
 const body=rows.map(r=>JSON.stringify(r)).join('\n')+'\n';
 const name='batch-'+String(i/500+1).padStart(2,'0')+'.jsonl.gz';
 const blob=gzipSync(body,{level:9});
 if(check){
  const existing=await readFile(new URL(name,out));
  assert.equal(gunzipSync(existing).toString('utf8'),body,'Snapshot drift: '+name);
 }else await writeFile(new URL(name,out),blob);
 shards.push({file:name,count:rows.length,start_level:rows[0].level_number,end_level:rows.at(-1).level_number,uncompressed_sha256:hash(body),gzip_sha256:hash(blob)});
}
const levelBody=JSON.stringify(manifest.levels)+'\n';
const levelCompressed=gzipSync(levelBody,{level:9});
const index=JSON.stringify({...manifest,levels:undefined,level_lessons:{file:'level-lessons.json.gz',count:500,uncompressed_sha256:hash(levelBody),gzip_sha256:hash(levelCompressed)},shards},null,2)+'\n';
if(check){
 const m=JSON.parse(await readFile(new URL('manifest.json',out),'utf8'));
 assert.equal(m.new_drafts,generated.length);
 assert.deepEqual(m.shards.map(x=>x.uncompressed_sha256),shards.map(x=>x.uncompressed_sha256));
 assert.equal(gunzipSync(await readFile(new URL('level-lessons.json.gz',out))).toString('utf8'),levelBody);
 assert.equal(m.level_lessons.uncompressed_sha256,hash(levelBody));
}else{
 await writeFile(new URL('level-lessons.json.gz',out),levelCompressed);
 await writeFile(new URL('manifest.json',out),index);
}
console.log(JSON.stringify({snapshot_items:generated.length,shards:shards.length,verified:check}));
