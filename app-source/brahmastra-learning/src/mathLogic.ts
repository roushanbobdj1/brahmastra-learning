export const mathLevels = ['Beginner','Foundation','Intermediate','Advanced','Master'] as const;
export type MathLevel = 0|1|2|3|4;
export const mathTopics = [
 ['mixed','Mixed practice','मिश्रित अभ्यास','✦',0],
 ['addition','Addition','जोड़','+',0],
 ['subtraction','Subtraction','घटाव','−',0],
 ['multiplication','Multiplication','गुणा','×',0],
 ['division','Division','भाग','÷',0],
 ['tables','Tables','पहाड़े','▦',0],
 ['squares','Squares','वर्ग','²',0],
 ['cubes','Cubes','घन','³',1],
 ['roots','Square roots','वर्गमूल','√',1],
 ['cubeRoots','Cube roots','घनमूल','∛',2],
 ['percentage','Percentage','प्रतिशत','%',1],
 ['fraction','Fraction to percent','भिन्न से प्रतिशत','½',1],
 ['decimal','Decimal to percent','दशमलव से प्रतिशत','0.5',1],
 ['simplification','Simplification','सरलीकरण','( )',1],
 ['approximation','Approximation','सन्निकटन','≈',1],
 ['divisibility','Divisibility','विभाज्यता','÷?',1],
 ['hcf','HCF','महत्तम समापवर्तक','H',2],
 ['lcm','LCM','लघुत्तम समापवर्त्य','L',2],
 ['series','Number series','संख्या श्रृंखला','…',1],
] as const;
export type MathTopic=typeof mathTopics[number][0];
export type MathMode='rapid'|'mental'|'record'|'survival'|'memory'|'daily';
export type MathLanguage='en'|'hi';
export type MathQuestion={topic:Exclude<MathTopic,'mixed'>;prompt:string;promptHi?:string;answer:number;options:number[];explanation:string;explanationHi:string};
export type MathAttempt={id:string;day:string;mode:MathMode;level:MathLevel;topic:MathTopic;correct:number;total:number;seconds:number;bestStreak:number;mistakes:Partial<Record<MathTopic,{correct:number;total:number}>>;duration:number};
const modes=['rapid','mental','record','survival','memory','daily'] as const;
export const clampLevel=(v:number):MathLevel=>Math.max(0,Math.min(4,Math.floor(v))) as MathLevel;
export function hashSeed(value:string){let h=2166136261;for(let i=0;i<value.length;i++)h=Math.imul(h^value.charCodeAt(i),16777619);return h>>>0;}
export function mathRandom(seed:number){let state=(seed>>>0)||0x9e3779b9;return ()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};}
function integer(r:()=>number,a:number,b:number){return a+Math.floor(r()*(b-a+1));}
function shuffle<T>(values:T[],r:()=>number){const a=[...values];for(let i=a.length-1;i>0;i--){const j=integer(r,0,i);[a[i],a[j]]=[a[j],a[i]];}return a;}
export function gcd(a:number,b:number):number {while(b){[a,b]=[b,a%b];}return a;}
export function parseMathAnswer(value:string):number|null {
 const normal=value.trim().replace(/[०-९]/g,v=>String(v.charCodeAt(0)-0x966)).replace(/^−/,'-');
 if(!/^-?\d{1,12}$/.test(normal))return null;
 const n=Number(normal);return Number.isSafeInteger(n)?n:null;
}
function alternatives(answer:number,r:()=>number){const values=new Set([answer]);const scale=Math.max(1,Math.floor(Math.abs(answer)/12));for(let i=0;values.size<4&&i<30;i++){const diff=integer(r,1,Math.min(scale+5,1000));values.add(Math.max(0,answer+(r()<.5?-diff:diff)));}for(let i=1;values.size<4;i++)values.add(answer+i);return shuffle([...values],r);}
export function makeMathQuestion(topic:MathTopic,level:MathLevel,seed:number,index=0):MathQuestion{
 const r=mathRandom((seed^Math.imul(index+1,0x9e3779b1))>>>0);
 const eligible=mathTopics.filter(t=>t[0]!=='mixed'&&t[4]<=level);
 const kind=(topic==='mixed'?eligible[integer(r,0,eligible.length-1)][0]:topic) as Exclude<MathTopic,'mixed'>;
 const limit=[9,49,150,450,999][level];
 const a=integer(r,2,limit),b=integer(r,2,limit);
 let prompt='',promptHi:string|undefined,answer=0,explanation='',explanationHi='',options:number[]|undefined;
 const set=(p:string,n:number,en:string,hi:string,hp?:string)=>{prompt=p;answer=n;explanation=en;explanationHi=hi;promptHi=hp;};
 switch(kind){
 case 'addition':set(a+' + '+b,a+b,'Split '+b+' into '+Math.floor(b/10)*10+' and '+b%10+'. Add each part to '+a+'.',''+b+' को दहाई और इकाई में बाँटकर '+a+' में जोड़ें।');break;
 case 'subtraction':{const x=Math.max(a,b),y=Math.min(a,b);set(x+' − '+y,x-y,'Subtract '+Math.floor(y/10)*10+' first, then '+y%10+'.','पहले '+Math.floor(y/10)*10+' घटाएँ, फिर '+y%10+' घटाएँ।');break;}
 case 'multiplication':{const x=integer(r,2,[9,29,99,199,499][level]),y=integer(r,2,[9,12,29,49,99][level]);const split=Math.floor(y/10)*10;set(x+' × '+y,x*y,split?x+' × '+split+' + '+x+' × '+(y%10)+' = '+x*y:'Use the '+x+' times table: '+x+' × '+y+' = '+x*y,split?y+' को '+split+' और '+y%10+' में बाँटकर अलग-अलग गुणा और जोड़ करें।':x+' का पहाड़ा लगाएँ।');break;}
 case 'division':{const d=integer(r,2,[9,12,25,50,99][level]),q=integer(r,2,[9,20,50,99,199][level]);set(d*q+' ÷ '+d,q,'Check by multiplying: '+d+' × '+q+' = '+d*q+'.','उलटा गुणा जाँचें: '+d+' × '+q+' = '+d*q+'।');break;}
 case 'tables':{const x=integer(r,2,[10,18,25,35,50][level]),y=integer(r,2,12);set(x+' × '+y,x*y,'Recall the '+x+' times table.',''+x+' का पहाड़ा याद करें।');break;}
 case 'squares':{const x=integer(r,2,[12,25,40,70,100][level]);const t=Math.round(x/10)*10,d=x-t;set(x+'²',x*x,'Use (a + b)²: '+t+'² + 2 × '+t+' × ('+d+') + ('+d+')² = '+x*x+'.','निकटतम दहाई '+t+' लेकर (क + ख)² = क² + 2कख + ख² लगाएँ।');break;}
 case 'cubes':{const x=integer(r,2,[6,10,15,22,30][level]);set(x+'³',x**3,x+' × '+x+' = '+x*x+'; multiply once more by '+x+'.','पहले '+x+' का वर्ग '+x*x+' निकालें, फिर '+x+' से गुणा करें।');break;}
 case 'roots':{const x=integer(r,2,[12,25,40,70,100][level]);set('√'+x*x,x,x+' × '+x+' = '+x*x+'.',''+x+' × '+x+' = '+x*x+' इसलिए वर्गमूल '+x+' है।');break;}
 case 'cubeRoots':{const x=integer(r,2,[6,10,15,22,30][level]);set('∛'+x**3,x,x+' × '+x+' × '+x+' = '+x**3+'.',''+x+' को तीन बार गुणा करने से '+x**3+' मिलता है।');break;}
 case 'percentage':{const p=[5,10,12.5,20,25,40,50,75][integer(r,0,level<2?4:7)];const denominator=p===12.5?8:100/gcd(p,100);const base=denominator*integer(r,1,[8,16,30,60,100][level]);set(p+'% of '+base,base*p/100,'Multiply '+base+' by '+p+' and divide by 100.',''+base+' को '+p+' से गुणा करके 100 से भाग दें।',base+' का '+p+'%');break;}
 case 'fraction':{const den=[2,4,5,10,20,25,50,100][integer(r,0,Math.min(7,level+3))],num=integer(r,1,den-1);set(num+'/'+den+' = ?%',num*100/den,'Multiply the fraction by 100: '+num+' × 100 ÷ '+den+'.','भिन्न को 100 से गुणा करें: '+num+' × 100 ÷ '+den+'।');break;}
 case 'decimal':{const n=integer(r,1,[9,99,199,499,999][level]);set((n/100).toFixed(2)+' = ?%',n,'Multiply the decimal by 100 (move the decimal point two places right).','दशमलव को 100 से गुणा करें, यानी दशमलव बिंदु दो स्थान दाएँ ले जाएँ।');break;}
 case 'simplification':{const x=integer(r,2,level*8+7),y=integer(r,2,12),z=integer(r,2,10);if(level>=3)set('('+x+' + '+y+') × '+z,(x+y)*z,'Calculate brackets first: '+x+' + '+y+' = '+(x+y)+', then multiply.','पहले कोष्ठक जोड़ें, फिर गुणा करें।');else set(x+' + '+y+' × '+z,x+y*z,'Multiply first: '+y+' × '+z+' = '+y*z+', then add '+x+'.','पहले गुणा '+y+' × '+z+' करें, फिर '+x+' जोड़ें।');break;}
 case 'approximation':{const unit=level<2?10:level<4?100:1000;const x=integer(r,1,9*unit);const n=Math.floor((x+unit/2)/unit)*unit;set('Round '+x+' to nearest '+unit,n,'Compare the lower and upper multiples. At the midpoint, round up.','नीचे और ऊपर वाले गुणज से दूरी देखें। ठीक बीच में हो तो ऊपर गोल करें।',x+' को निकटतम '+unit+' तक गोल करें');break;}
 case 'divisibility':{const d=[3,4,6,8,9,11,12][integer(r,0,Math.min(level+1,6))],x=d*integer(r,2,limit);set('Which number is divisible by '+d+'?',x,x+' ÷ '+d+' = '+x/d+' with no remainder.',''+x+' को '+d+' से भाग देने पर शेषफल शून्य है।','कौन-सी संख्या '+d+' से पूर्णतः विभाजित है?');options=shuffle([x,x+1,x+2,x+d+1],r);break;}
 case 'hcf':{const x=integer(r,2,[12,20,40,64,99][level]),y=integer(r,2,[12,20,40,64,99][level]);set('HCF('+x+', '+y+')',gcd(x,y),'Use successive remainders until the remainder is zero. The last non-zero divisor is '+gcd(x,y)+'.','यूक्लिड विधि में लगातार शेषफल निकालें। अंतिम गैर-शून्य भाजक '+gcd(x,y)+' है।','म.स.('+x+', '+y+')');break;}
 case 'lcm':{const x=integer(r,2,[10,15,25,35,49][level]),y=integer(r,2,[10,15,25,35,49][level]);set('LCM('+x+', '+y+')',x*y/gcd(x,y),'LCM = product ÷ HCF = '+x*y+' ÷ '+gcd(x,y)+'.','ल.स. = दोनों संख्याओं का गुणनफल ÷ म.स. = '+x*y+' ÷ '+gcd(x,y)+'।','ल.स.('+x+', '+y+')');break;}
 case 'series':{const x=integer(r,1,limit),d=integer(r,2,[5,10,15,25,50][level]);set([x,x+d,x+2*d,x+3*d,'?'].join(', '),x+4*d,'Add '+d+' between consecutive terms.','प्रत्येक क्रमागत पद में '+d+' जोड़ें।');break;}
 }
 return {topic:kind,prompt,promptHi,answer,options:options??alternatives(answer,r),explanation,explanationHi};
}
export function roundStreak(days:Iterable<string>,today:string){const dates=new Set(days);const prior=(day:string)=>{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);};let cursor=dates.has(today)?today:prior(today),n=0;while(dates.has(cursor)){n++;cursor=prior(cursor);}return n;}
export function validMathAttempt(value:unknown):value is MathAttempt {
 if(!value||typeof value!=='object')return false;const a=value as MathAttempt;
 return typeof a.id==='string'&&a.id.length<=100&&/^\d{4}-\d{2}-\d{2}$/.test(a.day)&&modes.includes(a.mode)&&mathTopics.some(t=>t[0]===a.topic)&&Number.isInteger(a.level)&&a.level>=0&&a.level<=4&&Number.isInteger(a.total)&&a.total>=1&&a.total<=200&&Number.isInteger(a.correct)&&a.correct>=0&&a.correct<=a.total&&Number.isFinite(a.seconds)&&a.seconds>=0&&a.seconds<=86400&&Number.isInteger(a.bestStreak)&&a.bestStreak>=0&&a.bestStreak<=a.correct&&Number.isInteger(a.duration)&&[0,30,60,120].includes(a.duration)&&!!a.mistakes&&typeof a.mistakes==='object'&&!Array.isArray(a.mistakes)&&Object.entries(a.mistakes).every(([key,v])=>mathTopics.some(t=>t[0]===key)&&!!v&&Number.isInteger(v.total)&&v.total>=1&&v.total<=a.total&&Number.isInteger(v.correct)&&v.correct>=0&&v.correct<=v.total);
}
export function summarizeMath(entries:MathAttempt[],today:string){
 const total=entries.reduce((s,a)=>s+a.total,0),correct=entries.reduce((s,a)=>s+a.correct,0),seconds=entries.reduce((s,a)=>s+a.seconds,0);
 const topics:Partial<Record<MathTopic,{correct:number;total:number}>>={};
 for(const a of entries.slice(0,30))for(const [topic,v] of Object.entries(a.mistakes)){if(!v)continue;const key=topic as MathTopic;const old=topics[key]??{correct:0,total:0};topics[key]={correct:old.correct+v.correct,total:old.total+v.total};}
 const weak=Object.entries(topics).filter(([,v])=>!!v&&v.total>=3&&v.correct/v.total<.8).sort((a,b)=>a[1]!.correct/a[1]!.total-b[1]!.correct/b[1]!.total)[0]?.[0] as MathTopic|undefined;
 const best=entries.filter(a=>a.mode==='rapid'&&a.duration===60&&a.level>=0).reduce((max,a)=>Math.max(max,a.correct),0);
 return {total,correct,accuracy:total?Math.round(100*correct/total):0,average:total?seconds/total:0,streak:roundStreak(entries.map(a=>a.day),today),best,weak,xp:correct*10,days:new Set(entries.map(a=>a.day))};
}
