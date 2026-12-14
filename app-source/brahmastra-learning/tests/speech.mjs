import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source=fs.readFileSync(new URL('../src/speech.ts',import.meta.url),'utf8');
const js=ts.transpile(source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022});
const storage=new Map();
globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
globalThis.document={baseURI:'https://example.com/app/',addEventListener(){},removeEventListener(){},hidden:false};
const requests=[];
class MockWorker {
  constructor(url) { assert.equal(url.href,'https://example.com/app/mithi/worker.mjs'); }
  postMessage(message) {
    if (message.type==='init') {
      assert.equal(message.base,'https://example.com/app/mithi/models/');
      queueMicrotask(()=>this.onmessage({data:{type:'ready'}}));
    }
    if (message.type==='synth') {
      requests.push(message);
      queueMicrotask(()=>{
        this.onmessage({data:{type:'chunk',id:message.id,audio:new Float32Array(100)}});
        this.onmessage({data:{type:'done',id:message.id}});
      });
    }
  }
  terminate(){}
}
class MockAudioContext {
  destination={};
  resume(){return Promise.resolve();}
  createBuffer(_channels,length){return {length,getChannelData:()=>new Float32Array(length)};}
  createBufferSource(){return {connect(){},start(){queueMicrotask(()=>this.onended?.());},stop(){this.onended?.();}};}
}
globalThis.window={Worker:MockWorker,AudioContext:MockAudioContext};
globalThis.Worker=MockWorker;globalThis.AudioContext=MockAudioContext;
const {voiceOptions,savedVoice,chooseVoice,quizSpeechText,speechParts,playSpeech}=
  await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
assert.deepEqual(voiceOptions,{en:{female:'charvi',male:'satvik'},hi:{female:'charvi',male:'satvik'}});
assert.equal(savedVoice('hi'),'charvi');
chooseVoice('hi','satvik');
chooseVoice('hi','invalid');
assert.equal(savedVoice('hi'),'satvik');
assert.equal(quizSpeechText('कौन-सा शब्द सही है?'),'कौन सा शब्द सही है');
assert.equal(quizSpeechText('What is 18:30? (A) 6:30 p.m.'),'What is 18 30 A 6 30 p m');
assert.deepEqual(speechParts('English for नमस्ते'),[
  {text:'English for ',lang:'en-IN'},{text:'नमस्ते',lang:'hi-IN'},
]);
let ended=0;
playSpeech('कौन-सा शब्द सही है?','hi',{end:()=>ended++},.68,'quiz');
await new Promise(resolve=>setTimeout(resolve,10));
assert.equal(ended,1);
assert.deepEqual(requests.map(({text,lang,voice,opts})=>({text,lang,voice,speed:opts.speed})),[
  {text:'कौन सा शब्द सही है',lang:'hi',voice:'satvik',speed:.68},
]);
playSpeech('कौन-सा शब्द सही है?','hi',{end:()=>ended++},.68,'quiz');
await new Promise(resolve=>setTimeout(resolve,10));
assert.equal(ended,2);
assert.equal(requests.length,1,'Repeated playback should reuse generated audio.');
console.log('PASS: local Hindi/English voices, quiz symbols, local synthesis and playback cache.');
