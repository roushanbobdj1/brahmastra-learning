import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../supabase/functions/_shared/math-engine.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {mathTopics,makeMathQuestion,parseMathAnswer,roundStreak,validMathAttempt,summarizeMath,hashSeed,nextMathQuestion,replayMathRound,mathXp,mathQuestionKey,recentMathKeys,mathRecipeQuestion}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const integerParts=s=>s.match(/\d+/g).map(Number);
let n=0;
for(const [topic] of mathTopics)for(let level=0;level<5;level++)for(let i=0;i<200;i++){
 const q=makeMathQuestion(topic,level,hashSeed('seed'+i),i);
 assert.deepEqual(q,makeMathQuestion(topic,level,hashSeed('seed'+i),i));
 assert(Number.isSafeInteger(q.answer),JSON.stringify(q));
 assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);assert.equal(q.options.filter(x=>x===q.answer).length,1);
 assert(q.options.every(Number.isSafeInteger));assert(q.explanation.length>5);assert(/[ऀ-ॿ]/u.test(q.explanationHi));
 const p=integerParts(q.prompt);
 switch(q.topic){
 case 'addition':assert.equal(q.answer,p[0]+p[1]);break;
 case 'subtraction':assert.equal(q.answer,p[0]-p[1]);break;
 case 'tables':case 'multiplication':assert.equal(q.answer,p[0]*p[1]);break;
 case 'division':assert.equal(q.answer*p[1],p[0]);break;
 case 'squares':assert.equal(q.answer,p[0]**2);break;
 case 'cubes':assert.equal(q.answer,p[0]**3);break;
 case 'roots':assert.equal(q.answer**2,p[0]);break;
 case 'cubeRoots':assert.equal(q.answer**3,p[0]);break;
 case 'percentage':{const [percent,base]=q.prompt.match(/\d+(?:\.\d+)?/g).map(Number);assert.equal(q.answer,percent*base/100);break;}
 case 'fraction':assert.equal(q.answer,p[0]*100/p[1]);break;
 case 'decimal':assert.equal(q.answer,Math.round(Number(q.prompt.split(' ')[0])*100));break;
 case 'simplification':assert.equal(q.answer,q.prompt.startsWith('(')?(p[0]+p[1])*p[2]:p[0]+p[1]*p[2]);break;
 case 'approximation':assert.equal(q.answer,Math.round(p[0]/p[1])*p[1]);break;
 case 'divisibility':assert.equal(q.options.filter(x=>x%p[0]===0).length,1);assert.equal(q.answer%p[0],0);break;
 case 'hcf':{const expected=Array.from({length:Math.min(...p)},(_,i)=>i+1).filter(x=>p.every(v=>v%x===0)).at(-1);assert.equal(q.answer,expected);break;}
 case 'lcm':{let expected=Math.max(...p);while(p.some(x=>expected%x))expected++;assert.equal(q.answer,expected);break;}
 case 'series':assert.equal(q.answer,p[3]+(p[3]-p[2])+(p[3]-p[2]-(p[2]-p[1])));break;
 case 'profitLoss':assert.equal(q.answer,p[0]*(100+(q.prompt.includes('profit')?p[1]:-p[1]))/100);break;
 case 'ratio':assert.equal(q.answer,p[1]*p[2]/p[0]);break;
 case 'average':assert.equal(q.answer,p.reduce((a,b)=>a+b,0)/p.length);break;
 case 'work':assert.equal(q.answer,p[0]*p[1]/(p[0]+p[1]));break;
 case 'speed':assert.equal(q.answer,q.prompt.includes('for')?p[0]*p[1]:p[0]/p[1]);break;
 case 'remainder':assert.equal(q.answer,p[0]%p[1]);break;
 }
 n++;
}
assert.equal(parseMathAnswer(' १२३ '),123);assert.equal(parseMathAnswer('−5'),-5);
for(const invalid of ['','1.2','1e3','+1','1+2','NaN','Infinity','999999999999999'])assert.equal(parseMathAnswer(invalid),null);
assert.equal(roundStreak(['2026-12-14','2026-12-15','2026-12-16'],'2026-12-17'),3);
assert.equal(roundStreak(['2026-12-14','2026-12-17'],'2026-12-17'),1);
assert.equal(roundStreak(['2026-11-30','2026-12-01'],'2026-12-01'),2);
const attempt={id:'a',day:'2026-12-17',mode:'rapid',level:0,topic:'mixed',correct:4,total:10,seconds:60,bestStreak:2,duration:60,mistakes:{addition:{total:10,correct:4}}};
assert(validMathAttempt(attempt));assert(!validMathAttempt({...attempt,correct:11}));assert(!validMathAttempt({...attempt,seconds:-1}));assert(!validMathAttempt({...attempt,mistakes:{addition:{total:1,correct:2}}}));
const stats=summarizeMath([attempt],attempt.day);assert.equal(stats.best,4);assert.equal(stats.accuracy,40);assert.equal(stats.streak,1);assert.equal(stats.weak,'addition');assert.equal(stats.xp,40);
console.log('PASS Math Speed Lab: '+n+' deterministic calculation questions, unique options, independent answer checks, Hindi digits, streak and progress validation.');

const config={id:'round',day:'2026-12-20',mode:'daily',topic:'mixed',level:2,duration:0,seed:42};
const seen=new Set(),answers=[];for(let i=0;i<10;i++)answers.push(nextMathQuestion(config,i,i,seen).answer);
assert.equal(replayMathRound(config,answers,20).correct,10);
assert.equal(replayMathRound(config,answers.slice(0,9),20),null);
assert.equal(replayMathRound(config,[...answers,1],20),null);
assert.equal(replayMathRound(config,[999999,...answers.slice(1)],20),null);
assert.equal(mathXp([{...attempt,mode:'daily'},{...attempt,mode:'daily',id:'b'}]),40);

const v3={...config,version:3,mode:'mental',topic:'addition',level:3,recentKeys:[]};
const first=new Set(),a1=Array.from({length:10},(_,i)=>nextMathQuestion(v3,i,i,first));
const keys=a1.map(mathQuestionKey);
assert.equal(new Set(keys).size,10);
const second=new Set(),v3b={...v3,mode:'record',seed:43,recentKeys:keys};
const a2=Array.from({length:10},(_,i)=>nextMathQuestion(v3b,i,i,second));
assert(a2.every(q=>!keys.includes(mathQuestionKey(q))));
assert.deepEqual(replayMathRound(v3b,a2.map(q=>q.answer),20).questionKeys,a2.map(mathQuestionKey));
assert.equal(mathQuestionKey({topic:'addition',prompt:'3 + 5'}),mathQuestionKey({topic:'addition',prompt:'5 + 3'}));
assert.equal(mathQuestionKey({topic:'tables',prompt:'3 × 5'}),mathQuestionKey({topic:'multiplication',prompt:'5 × 3'}));
const small={...v3,mode:'rapid',topic:'squares',level:0,duration:60};
const tiny=new Set(),tinyQuestions=Array.from({length:48},(_,i)=>nextMathQuestion(small,i,i,tiny));
assert.equal(new Set(tinyQuestions.slice(0,24).map(mathQuestionKey)).size,24);
assert.equal(new Set(tinyQuestions.slice(24,48).map(mathQuestionKey)).size,24);
assert.deepEqual(replayMathRound(small,tinyQuestions.map(q=>q.answer),60).questionKeys,tinyQuestions.map(mathQuestionKey));
assert.deepEqual(recentMathKeys(['12345678','87654321','12345678','invalid']),['87654321','12345678']);
assert.equal(recentMathKeys(Array.from({length:1200},(_,i)=>i.toString(16).padStart(8,'0'))).length,1000);
for(let i=0;i<10;i++){
 const old=nextMathQuestion(config,i,i,new Set());
 const fresh=nextMathQuestion({...config,version:3,recentKeys:keys},i,i,new Set());
 assert.deepEqual(fresh,old);
}
console.log('PASS Math repeat checks: commutative equivalents, cross-mode history, finite-pool fallback, server replay and daily compatibility.');

const recipes={addition:[10,12],subtraction:[12,10],multiplication:[10,12],division:[8,12],tables:[11,12],squares:[28],cubes:[18],roots:[35],cubeRoots:[22],percentage:[25,100],fraction:[3,4],decimal:[110],simplification:[3,4,5],approximation:[123,100],divisibility:[7,12],hcf:[20,30],lcm:[20,30],series:[2,4,1],profitLoss:[1000,25,1],ratio:[3,4,5],average:[3,6,9],work:[3,4,2],speed:[60,2,1],remainder:[7,10,3]};
const expected={addition:22,subtraction:2,multiplication:120,division:12,tables:132,squares:784,cubes:5832,roots:35,cubeRoots:22,percentage:25,fraction:75,decimal:110,simplification:23,approximation:100,divisibility:84,hcf:10,lcm:60,series:24,profitLoss:1250,ratio:20,average:6,work:24,speed:60,remainder:3};
for(const [topic,values] of Object.entries(recipes)){
 const q=mathRecipeQuestion({topic,level:2,values});
 assert(q,topic);assert.equal(q.answer,expected[topic],topic);assert.equal(new Set(q.options).size,4);assert(q.options.includes(q.answer));
}
assert.equal(mathRecipeQuestion({topic:'squares',level:0,values:[9999]}),null);
assert.equal(mathRecipeQuestion({topic:'fraction',level:2,values:[1,3]}),null);
const exhaustedConfig={...small,mode:'memory',duration:0,version:4,recentKeys:Array.from({length:24},(_,i)=>mathQuestionKey({topic:'squares',prompt:(i+2)+'²'})),apiRecipes:[{topic:'squares',level:0,values:[30]}]};
const apiSeen=new Set(),apiQs=Array.from({length:12},(_,i)=>nextMathQuestion(exhaustedConfig,i,i,apiSeen));
assert.equal(apiQs[0].answer,900);assert.equal(replayMathRound(exhaustedConfig,apiQs.map(q=>q.answer),25).correct,12);
assert.notEqual(nextMathQuestion({...exhaustedConfig,version:3},0,0,new Set()).answer,900);
console.log('PASS validated API recipes across all 24 topics, invalid inputs, exhaustion fallback and versioned replay.');
