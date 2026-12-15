import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = (await readFile(new URL('../supabase/functions/practice-voice-warm/index.ts',import.meta.url),'utf8'))
  .replace(/^import .*;\n/gm,'');
const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText;
const job = {id:'job',text_value:'नमस्ते   भारत',language:'hi',voice:'Kore'};
const calls = [];
let handler;
const Deno = {env:{get:key => ({EDITORIAL_CRON_SECRET:'cron',SUPABASE_URL:'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY:'service'})[key]},serve:callback => { handler=callback; }};
const server = {
  rpc:async (name,args) => {
    calls.push({name,args});
    return {data:name==='claim_practice_voice_jobs'?[job]:null};
  },
  storage:{from:bucket => {
    assert.equal(bucket,'course-voice');
    return {info:async name => {calls.push({info:name});return {data:{id:'cached'}};},
      upload:async () => {throw Error('Cached audio should not be regenerated');}};
  }},
};
new Function('Deno','createClient','routedGeminiFetch','hasGeminiKey',code)(Deno,()=>server,
  () => {throw Error('Cached audio must not call Gemini');},()=>true);
const request = token => new Request('https://app.test/functions/v1/practice-voice-warm',{
  method:'POST',headers:{'x-editorial-cron':token},body:'{}',
});
assert.equal((await handler(request('wrong'))).status,403);
assert.equal(calls.length,0);
const result = await handler(request('cron'));
assert.equal(result.status,200);
assert.equal((await result.json()).existing,1);
const normalized = job.text_value.normalize('NFC').replace(/\s+/gu,' ').trim();
const bytes = new TextEncoder().encode(JSON.stringify([1,'gemini-3.8-flash-lite-tts',normalized,'hi','Kore']));
const expected = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
  byte => byte.toString(16).padStart(2,'0')).join('')+'.wav';
assert.equal(calls.find(call => call.info)?.info,expected);
assert.equal(calls.at(-1).name,'finish_practice_voice_job');
assert.equal(calls.at(-1).args.succeeded,true);
console.log('PASS practice voice: cron authorization, clip hash and cached delivery.');
