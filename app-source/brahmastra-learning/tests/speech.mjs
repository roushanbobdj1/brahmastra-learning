import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source=fs.readFileSync(new URL('../src/speech.ts',import.meta.url),'utf8');
const js=ts.transpile(source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022});
const storage=new Map();
globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
globalThis.document={baseURI:'https://example.com/app/',hidden:false,addEventListener(){},removeEventListener(){}};
const posted=[];let voiceWorker;
class MockWorker {
  constructor(url) {assert.equal(url.href,'https://example.com/app/mithi/worker.mjs');voiceWorker=this;}
  postMessage(message) {posted.push(message);}
  emit(message) {this.onmessage({data:message});}
  terminate(){}
}
let starts=0,stops=0,resumes=0;
class MockAudioContext {
  destination={};currentTime=0;
  resume(){resumes++;return Promise.resolve();}
  createBuffer(_channels,length,rate){return {length,duration:length/rate,getChannelData:()=>new Float32Array(length)};}
  createBufferSource(){return {connect(){},start(){starts++;},stop(){stops++;this.onended?.();}};}
}
let idle;
globalThis.window={Worker:MockWorker,AudioContext:MockAudioContext,requestIdleCallback:callback=>{idle=callback;return 1;}};
globalThis.Worker=MockWorker;globalThis.AudioContext=MockAudioContext;
const speech=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const {voiceOptions,savedVoice,chooseVoice,quizSpeechText,speechParts,playSpeech,stopSpeech,prefetchSpeech,scheduleVoicePreload,voiceIsReady}=speech;
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const synths=()=>posted.filter(message=>message.type==='synth');
const emitAudio=(request,done=true)=>{voiceWorker.emit({type:'chunk',id:request.id,audio:new Float32Array(2400)});if(done)voiceWorker.emit({type:'done',id:request.id});};
assert.deepEqual(voiceOptions,{en:{female:'charvi',male:'satvik'},hi:{female:'charvi',male:'satvik'}});
chooseVoice('hi','satvik');chooseVoice('hi','invalid');assert.equal(savedVoice('hi'),'satvik');
assert.equal(quizSpeechText('कौन-सा शब्द सही है?'),'कौन सा शब्द सही है');
assert.equal(quizSpeechText('What is 18:30? (A) 6:30 p.m.'),'What is 18 30 A 6 30 p m');
assert.deepEqual(speechParts('English for नमस्ते'),[{text:'English for ',lang:'en-IN'},{text:'नमस्ते',lang:'hi-IN'}]);
scheduleVoicePreload();assert.equal(posted.length,0);idle();
assert.equal(posted[0].type,'init');assert.equal(posted[0].base,'https://example.com/app/mithi/models/');
let state='';const stopLoading=playSpeech('कौन-सा शब्द सही है?','hi',{
  loading:()=>state='Voice loading…',starting:()=>state='Starting…',start:()=>state='Stop',stop:()=>state='idle'
},.68,'quiz');
assert.equal(state,'Voice loading…');assert.equal(resumes,1,'AudioContext unlock happens inside tap call');
await tick();assert.equal(synths().length,0,'UI remains responsive while model loads');
voiceWorker.emit({type:'ready'});await tick();
assert.equal(voiceIsReady(),true);
assert.deepEqual(posted.filter(message=>message.type==='warmup').map(({lang,text})=>[lang,text]),[['hi','नमस्ते'],['en','Hello']]);
const first=synths()[0];assert.deepEqual([first.text,first.lang,first.voice,first.opts.speed],['कौन सा शब्द सही है','hi','satvik',.68]);
assert.equal(state,'Starting…');emitAudio(first,false);
assert.equal(starts,1,'Playback starts on first chunk before done');assert.equal(state,'Stop');
stopLoading();assert.equal(stops,1);assert.deepEqual([posted.at(-1).type,posted.at(-1).id],['stop',first.id]);
voiceWorker.emit({type:'chunk',id:first.id,audio:new Float32Array(2400)});
voiceWorker.emit({type:'done',id:first.id});assert.equal(starts,1,'Late chunks cannot play after stop');
playSpeech('कौन-सा शब्द सही है?','hi',{},.68,'quiz');await tick();
const again=synths().at(-1);assert.notEqual(again.id,first.id,'Cancelled audio is not cached');
emitAudio(again);await tick();stopSpeech();
const cancelPrefetch=prefetchSpeech('Hello learner','en');await tick();
const english=synths().at(-1);assert.equal(english.lang,'en');assert.equal(english.voice,'charvi');
emitAudio(english);await tick();cancelPrefetch();
const count=synths().length;
playSpeech('Hello learner','en');await tick();assert.equal(synths().length,count,'Cached lesson replays without synthesis');stopSpeech();
playSpeech('Hello learner','en',{},.68);await tick();
const slower=synths().at(-1);assert.equal(slower.opts.speed,.68,'Speed is part of the cache key');emitAudio(slower);await tick();stopSpeech();
chooseVoice('en','satvik');playSpeech('Hello learner','en');await tick();
const male=synths().at(-1);assert.equal(male.voice,'satvik','Voice is part of the cache key');emitAudio(male);await tick();stopSpeech();
const cancelShared=prefetchSpeech('shared request','en');await tick();
const shared=synths().at(-1);playSpeech('shared request','en');await tick();
emitAudio(shared,false);stopSpeech();assert.deepEqual([posted.at(-1).type,posted.at(-1).id],['stop',shared.id],'Stop cancels worker even when prefetch shares the request');
voiceWorker.emit({type:'chunk',id:shared.id,audio:new Float32Array(2400)});cancelShared();
const cancelQuiz=prefetchSpeech('कौन-सा सही है? (A) हाँ','hi',.86,'quiz');await tick();
const quiz=synths().at(-1);assert.equal(quiz.text,'कौन सा सही है A हाँ');
cancelQuiz();assert.equal(posted.at(-1).type,'stop');
console.log('PASS: idle preload, both warm-ups, tap unlock, first-chunk playback, stop, cache, Hindi quiz and English prefetch.');
