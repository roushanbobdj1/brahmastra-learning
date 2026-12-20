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
 ['profitLoss','Profit and loss','लाभ और हानि','₹',2],
 ['ratio','Ratio and proportion','अनुपात और समानुपात',':',1],
 ['average','Average','औसत','x̄',1],
 ['work','Time and work','समय और कार्य','◷',2],
 ['speed','Speed and distance','चाल और दूरी','↔',2],
 ['remainder','Remainders','शेषफल','%',1],
] as const;
export type MathTopic=typeof mathTopics[number][0];
export type MathMode='rapid'|'mental'|'record'|'survival'|'memory'|'daily';
export type MathLanguage='en'|'hi';
export type MathQuestion={topic:Exclude<MathTopic,'mixed'>;prompt:string;promptHi?:string;answer:number;options:number[];explanation:string;explanationHi:string};
export type MathAttempt={id:string;day:string;mode:MathMode;level:MathLevel;topic:MathTopic;correct:number;total:number;seconds:number;bestStreak:number;mistakes:Partial<Record<MathTopic,{correct:number;total:number}>>;duration:number;verified?:boolean;xp?:number;questionKeys?:string[]};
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
export function makeMathQuestion(topic:MathTopic,level:MathLevel,seed:number,index=0,expanded=false):MathQuestion{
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
 case 'tables':{const x=integer(r,2,(expanded?[12,20,30,40,50]:[10,18,25,35,50])[level]),y=integer(r,2,expanded?15:12);set(x+' × '+y,x*y,'Recall the '+x+' times table.',''+x+' का पहाड़ा याद करें।');break;}
 case 'squares':{const x=integer(r,2,(expanded?[25,45,65,90,120]:[20,35,50,75,100])[level]);const t=Math.round(x/10)*10,d=x-t;set(x+'²',x*x,'Use (a + b)²: '+t+'² + 2 × '+t+' × ('+d+') + ('+d+')² = '+x*x+'.','निकटतम दहाई '+t+' लेकर (क + ख)² = क² + 2कख + ख² लगाएँ।');break;}
 case 'cubes':{const x=integer(r,2,(expanded?[10,18,25,35,45]:[8,15,20,30,40])[level]);set(x+'³',x**3,x+' × '+x+' = '+x*x+'; multiply once more by '+x+'.','पहले '+x+' का वर्ग '+x*x+' निकालें, फिर '+x+' से गुणा करें।');break;}
 case 'roots':{const x=integer(r,2,(expanded?[16,32,50,90,120]:[12,25,40,70,100])[level]);set('√'+x*x,x,x+' × '+x+' = '+x*x+'.',''+x+' × '+x+' = '+x*x+' इसलिए वर्गमूल '+x+' है।');break;}
 case 'cubeRoots':{const x=integer(r,2,(expanded?[8,12,20,28,36]:[6,10,15,22,30])[level]);set('∛'+x**3,x,x+' × '+x+' × '+x+' = '+x**3+'.',''+x+' को तीन बार गुणा करने से '+x**3+' मिलता है।');break;}
 case 'percentage':{const p=[5,10,12.5,20,25,40,50,75][integer(r,0,level<2?4:7)];const denominator=p===12.5?8:100/gcd(p,100);const base=denominator*integer(r,1,[8,16,30,60,100][level]);set(p+'% of '+base,base*p/100,'Multiply '+base+' by '+p+' and divide by 100.',''+base+' को '+p+' से गुणा करके 100 से भाग दें।',base+' का '+p+'%');break;}
 case 'fraction':{const den=[2,4,5,10,20,25,50,100][integer(r,0,Math.min(7,level+3))],num=integer(r,1,den-1);set(num+'/'+den+' = ?%',num*100/den,'Multiply the fraction by 100: '+num+' × 100 ÷ '+den+'.','भिन्न को 100 से गुणा करें: '+num+' × 100 ÷ '+den+'।');break;}
 case 'decimal':{const n=integer(r,1,[9,99,199,499,999][level]);set((n/100).toFixed(2)+' = ?%',n,'Multiply the decimal by 100 (move the decimal point two places right).','दशमलव को 100 से गुणा करें, यानी दशमलव बिंदु दो स्थान दाएँ ले जाएँ।');break;}
 case 'simplification':{const x=integer(r,2,level*8+7),y=integer(r,2,12),z=integer(r,2,10);if(level>=3)set('('+x+' + '+y+') × '+z,(x+y)*z,'Calculate brackets first: '+x+' + '+y+' = '+(x+y)+', then multiply.','पहले कोष्ठक जोड़ें, फिर गुणा करें।');else set(x+' + '+y+' × '+z,x+y*z,'Multiply first: '+y+' × '+z+' = '+y*z+', then add '+x+'.','पहले गुणा '+y+' × '+z+' करें, फिर '+x+' जोड़ें।');break;}
 case 'approximation':{const unit=level<2?10:level<4?100:1000;const x=integer(r,1,9*unit);const n=Math.floor((x+unit/2)/unit)*unit;set('Round '+x+' to nearest '+unit,n,'Compare the lower and upper multiples. At the midpoint, round up.','नीचे और ऊपर वाले गुणज से दूरी देखें। ठीक बीच में हो तो ऊपर गोल करें।',x+' को निकटतम '+unit+' तक गोल करें');break;}
 case 'divisibility':{const d=[3,4,6,8,9,11,12][integer(r,0,Math.min(level+1,6))],x=d*integer(r,2,limit);set('Which number is divisible by '+d+'?',x,x+' ÷ '+d+' = '+x/d+' with no remainder.',''+x+' को '+d+' से भाग देने पर शेषफल शून्य है।','कौन-सी संख्या '+d+' से पूर्णतः विभाजित है?');options=shuffle([x,x+1,x+2,x+d+1],r);break;}
 case 'hcf':{const x=integer(r,2,[12,20,40,64,99][level]),y=integer(r,2,[12,20,40,64,99][level]);set('HCF('+x+', '+y+')',gcd(x,y),'Use successive remainders until the remainder is zero. The last non-zero divisor is '+gcd(x,y)+'.','यूक्लिड विधि में लगातार शेषफल निकालें। अंतिम गैर-शून्य भाजक '+gcd(x,y)+' है।','म.स.('+x+', '+y+')');break;}
 case 'lcm':{const x=integer(r,2,[10,15,25,35,49][level]),y=integer(r,2,[10,15,25,35,49][level]);set('LCM('+x+', '+y+')',x*y/gcd(x,y),'LCM = product ÷ HCF = '+x*y+' ÷ '+gcd(x,y)+'.','ल.स. = दोनों संख्याओं का गुणनफल ÷ म.स. = '+x*y+' ÷ '+gcd(x,y)+'।','ल.स.('+x+', '+y+')');break;}
 case 'series':{const x=integer(r,1,limit),d=integer(r,2,[5,10,15,25,50][level]);const step=level>=2?integer(r,0,level-1):0;const values=[x,x+d,x+2*d+step,x+3*d+3*step];set([...values,'?'].join(', '),x+4*d+6*step,step?'The differences increase by '+step+' each time.':'Add '+d+' between consecutive terms.',step?'हर बार अंतर '+step+' से बढ़ता है।':'प्रत्येक क्रमागत पद में '+d+' जोड़ें।');break;}
 case 'profitLoss':{const cost=100*integer(r,1,level*8+4),percent=5*integer(r,1,level*2+2),gain=r()<.5;const price=cost*(100+(gain?percent:-percent))/100;set('Cost ₹'+cost+', '+(gain?'profit ':'loss ')+percent+'%: selling price?',price,'Multiply cost by '+(100+(gain?percent:-percent))+' ÷ 100.','क्रय मूल्य को '+(100+(gain?percent:-percent))+' से गुणा कर 100 से भाग दें।','क्रय मूल्य ₹'+cost+', '+percent+'% '+(gain?'लाभ':'हानि')+': विक्रय मूल्य?');break;}
 case 'ratio':{const x=integer(r,2,level*4+5),y=integer(r,2,level*5+6),k=integer(r,2,level*7+5);set(x+' : '+y+' = '+x*k+' : ?',y*k,'Scale both sides by '+k+'.','अनुपात के दोनों पदों को '+k+' से गुणा करें।');break;}
 case 'average':{const mean=integer(r,3,limit+10),offset=integer(r,1,Math.min(mean-1,level*8+5)),delta=integer(r,0,offset);const vals=shuffle([mean-offset,mean+delta,mean+offset-delta],r);set('Average of '+vals.join(', '),mean,'Add the three numbers and divide by 3.','तीनों संख्याओं को जोड़कर 3 से भाग दें।',vals.join(', ')+' का औसत?');break;}
 case 'work':{const x=integer(r,2,level+4),y=integer(r,2,level+5),k=integer(r,1,level+3);const a=x*(x+y)*k,b=y*(x+y)*k;set('A: '+a+' days, B: '+b+' days. Together?',x*y*k,'Together time = '+a+' × '+b+' ÷ ('+a+' + '+b+').','साथ में समय = दोनों समयों का गुणनफल ÷ योग।','क: '+a+' दिन, ख: '+b+' दिन। साथ में कितने दिन?');break;}
 case 'speed':{const speed=5*integer(r,2,level*7+6),hours=integer(r,2,level*2+4),distance=speed*hours;if(r()<.5)set(speed+' km/h for '+hours+' h: distance (km)?',distance,'Distance = speed × time.','दूरी = चाल × समय।',speed+' किमी/घंटा से '+hours+' घंटे: दूरी (किमी)?');else set(distance+' km in '+hours+' h: speed (km/h)?',speed,'Speed = distance ÷ time.','चाल = दूरी ÷ समय।',distance+' किमी '+hours+' घंटे में: चाल (किमी/घंटा)?');break;}
 case 'remainder':{const d=integer(r,2,level*9+6),q=integer(r,2,limit),rem=integer(r,0,d-1);set('Remainder of '+(d*q+rem)+' ÷ '+d,rem,'Subtract the largest multiple of '+d+' not exceeding the dividend.','भाज्य में से भाजक का सबसे बड़ा संभव गुणज घटाएँ।',(d*q+rem)+' ÷ '+d+' का शेषफल?');break;}
 }
 return {topic:kind,prompt,promptHi,answer,options:options??alternatives(answer,r),explanation,explanationHi};
}
export function roundStreak(days:Iterable<string>,today:string){const dates=new Set(days);const prior=(day:string)=>{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);};let cursor=dates.has(today)?today:prior(today),n=0;while(dates.has(cursor)){n++;cursor=prior(cursor);}return n;}
export function validMathAttempt(value:unknown):value is MathAttempt {
 if(!value||typeof value!=='object')return false;const a=value as MathAttempt;
 return typeof a.id==='string'&&a.id.length<=100&&/^\d{4}-\d{2}-\d{2}$/.test(a.day)&&modes.includes(a.mode)&&mathTopics.some(t=>t[0]===a.topic)&&Number.isInteger(a.level)&&a.level>=0&&a.level<=4&&Number.isInteger(a.total)&&a.total>=1&&a.total<=200&&Number.isInteger(a.correct)&&a.correct>=0&&a.correct<=a.total&&Number.isFinite(a.seconds)&&a.seconds>=0&&a.seconds<=86400&&Number.isInteger(a.bestStreak)&&a.bestStreak>=0&&a.bestStreak<=a.correct&&Number.isInteger(a.duration)&&[0,30,60,120].includes(a.duration)&&!!a.mistakes&&typeof a.mistakes==='object'&&!Array.isArray(a.mistakes)&&Object.entries(a.mistakes).every(([key,v])=>mathTopics.some(t=>t[0]===key)&&!!v&&Number.isInteger(v.total)&&v.total>=1&&v.total<=a.total&&Number.isInteger(v.correct)&&v.correct>=0&&v.correct<=v.total);
}
export function summarizeMath(entries:MathAttempt[],today:string,level?:MathLevel,topic?:MathTopic){
 const total=entries.reduce((s,a)=>s+a.total,0),correct=entries.reduce((s,a)=>s+a.correct,0),seconds=entries.reduce((s,a)=>s+a.seconds,0);
 const topics:Partial<Record<MathTopic,{correct:number;total:number}>>={};
 for(const a of entries.slice(0,30))for(const [topic,v] of Object.entries(a.mistakes)){if(!v)continue;const key=topic as MathTopic;const old=topics[key]??{correct:0,total:0};topics[key]={correct:old.correct+v.correct,total:old.total+v.total};}
 const weak=Object.entries(topics).filter(([,v])=>!!v&&v.total>=3&&v.correct/v.total<.8).sort((a,b)=>a[1]!.correct/a[1]!.total-b[1]!.correct/b[1]!.total)[0]?.[0] as MathTopic|undefined;
 const best=entries.filter(a=>a.mode==='rapid'&&a.duration===60&&(level===undefined||a.level===level)&&(topic===undefined||a.topic===topic)).reduce((max,a)=>Math.max(max,a.correct),0);
 return {total,correct,accuracy:total?Math.round(100*correct/total):0,average:total?seconds/total:0,streak:roundStreak(entries.map(a=>a.day),today),best,weak,xp:mathXp(entries),days:new Set(entries.map(a=>a.day))};
}

export type MathConfig={id:string;day:string;mode:MathMode;topic:MathTopic;level:MathLevel;duration:number;seed:number;version?:3|4;recentKeys?:string[];apiRecipes?:MathRecipe[]};
export const roundLimit=(mode:MathMode)=>mode==='rapid'?200:mode==='survival'?50:mode==='memory'?12:10;
export const terminal=(mode:MathMode,total:number,correct:number)=>total>=roundLimit(mode)||(mode==='survival'&&total-correct>=3);
// Stable, language-independent identity. Commutative calculations share their key.
export function mathQuestionKey(q:MathQuestion):string{
 const nums=q.prompt.match(/\d+(?:\.\d+)?/g)?.map(Number)??[];
 let canonical=q.topic+':'+q.prompt;
 if(['addition','multiplication','tables','hcf','lcm','average','work'].includes(q.topic)){
  canonical=(q.topic==='tables'?'multiplication':q.topic)+':'+nums.sort((a,b)=>a-b).join(',');
 }else if(q.topic==='divisibility')canonical=q.topic+':'+q.prompt+':'+q.options.slice().sort((a,b)=>a-b).join(',');
 return hashSeed(canonical).toString(16).padStart(8,'0');
}
export function recentMathKeys(keys:unknown):string[]{
 if(!Array.isArray(keys))return [];
 const valid=keys.filter((k):k is string=>typeof k==='string'&&/^[0-9a-f]{8}$/.test(k));
 return [...new Set(valid.reverse())].reverse().slice(-1000);
}
// External AI proposes integers only. The shared engine validates and computes every question.
export type MathRecipe={topic:Exclude<MathTopic,'mixed'>;level:MathLevel;values:number[]};
export function mathRecipeQuestion(recipe:MathRecipe):MathQuestion|null{
 if(!recipe||!Array.isArray(recipe.values)||recipe.values.length<1||recipe.values.length>4||!recipe.values.every(Number.isSafeInteger)||!Number.isInteger(recipe.level)||recipe.level<0||recipe.level>4)return null;
 const {topic,level}=recipe, v=recipe.values;
 const entry=mathTopics.find(x=>x[0]===topic);if(!entry||entry[4]>level||!recipe.values.every(x=>x>=0&&x<=100000))return null;
 const [a,b,c]=v,cap=[12,60,180,500,1200][level];
 const inRange=(x:number,min:number,max:number)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 const pair=(max=cap)=>v.length===2&&inRange(a,2,max)&&inRange(b,2,max);
 const single=(max:number)=>v.length===1&&inRange(a,2,max);
 let prompt='',promptHi:string|undefined,answer=0,options:number[]|undefined;
 switch(topic){
 case 'addition':if(!pair())return null;prompt=a+' + '+b;answer=a+b;break;
 case 'subtraction':if(!pair()||a<b)return null;prompt=a+' − '+b;answer=a-b;break;
 case 'multiplication':case 'tables':if(!pair([12,30,60,100,200][level])||b>[15,20,30,50,100][level])return null;prompt=a+' × '+b;answer=a*b;break;
 case 'division':if(v.length!==2||!inRange(a,2,[12,20,35,60,100][level])||!inRange(b,2,cap))return null;prompt=a*b+' ÷ '+a;answer=b;break;
 case 'squares':if(!single([30,50,75,100,150][level]))return null;prompt=a+'²';answer=a*a;break;
 case 'cubes':if(!single([12,22,30,40,50][level]))return null;prompt=a+'³';answer=a**3;break;
 case 'roots':if(!single([20,40,60,100,150][level]))return null;prompt='√'+a*a;answer=a;break;
 case 'cubeRoots':if(!single([10,15,25,32,40][level]))return null;prompt='∛'+a**3;answer=a;break;
 case 'percentage':if(v.length!==2||!inRange(a,1,100)||!inRange(b,2,cap*10)||a*b%100!==0)return null;prompt=a+'% of '+b;promptHi=b+' का '+a+'%';answer=a*b/100;break;
 case 'fraction':if(v.length!==2||!inRange(b,2,100)||!inRange(a,1,b-1)||a*100%b!==0)return null;prompt=a+'/'+b+' = ?%';answer=a*100/b;break;
 case 'decimal':if(v.length!==1||!inRange(a,1,[15,120,250,600,1200][level]))return null;prompt=(a/100).toFixed(2)+' = ?%';answer=a;break;
 case 'simplification':if(v.length!==3||!inRange(a,2,level*8+10)||!inRange(b,2,15)||!inRange(c,2,12))return null;prompt=level>=3?'('+a+' + '+b+') × '+c:a+' + '+b+' × '+c;answer=level>=3?(a+b)*c:a+b*c;break;
 case 'approximation':if(v.length!==2||b!==(level<2?10:level<4?100:1000)||!inRange(a,1,12*b))return null;prompt='Round '+a+' to nearest '+b;promptHi=a+' को निकटतम '+b+' तक गोल करें';answer=Math.floor((a+b/2)/b)*b;break;
 case 'divisibility':if(v.length!==2||!inRange(a,3,[5,8,10,12,15][level])||!inRange(b,2,cap))return null;answer=a*b;prompt='Which number is divisible by '+a+'?';promptHi='कौन-सी संख्या '+a+' से पूर्णतः विभाजित है?';options=shuffle([answer,answer+1,answer+2,answer+a+1],mathRandom(hashSeed(prompt+answer)));break;
 case 'hcf':case 'lcm':if(!pair([15,25,45,75,110][level]))return null;prompt=topic.toUpperCase()+'('+a+', '+b+')';promptHi=(topic==='hcf'?'म.स.':'ल.स.')+'('+a+', '+b+')';answer=topic==='hcf'?gcd(a,b):a*b/gcd(a,b);break;
 case 'series':if(v.length!==3||!inRange(a,1,cap)||!inRange(b,2,[6,12,18,30,60][level])||!inRange(c,0,level))return null;prompt=[a,a+b,a+2*b+c,a+3*b+3*c,'?'].join(', ');answer=a+4*b+6*c;break;
 case 'profitLoss':if(v.length!==3||!inRange(a,100,cap*100)||!inRange(b,1,50)||!inRange(c,0,1)||a*b%100!==0)return null;prompt='Cost ₹'+a+', '+(c?'profit ':'loss ')+b+'%: selling price?';promptHi='क्रय मूल्य ₹'+a+', '+b+'% '+(c?'लाभ':'हानि')+': विक्रय मूल्य?';answer=a*(100+(c?b:-b))/100;break;
 case 'ratio':if(v.length!==3||!inRange(a,2,level*5+6)||!inRange(b,2,level*6+7)||!inRange(c,2,level*8+6))return null;prompt=a+' : '+b+' = '+a*c+' : ?';answer=b*c;break;
 case 'average':if(v.length!==3||!inRange(a,1,cap)||!inRange(b,1,cap)||!inRange(c,1,cap)||(a+b+c)%3!==0)return null;prompt='Average of '+v.join(', ');promptHi=v.join(', ')+' का औसत?';answer=(a+b+c)/3;break;
 case 'work':if(v.length!==3||!inRange(a,2,level+5)||!inRange(b,2,level+6)||!inRange(c,1,level+4))return null;{const x=a*(a+b)*c,y=b*(a+b)*c;prompt='A: '+x+' days, B: '+y+' days. Together?';promptHi='क: '+x+' दिन, ख: '+y+' दिन। साथ में कितने दिन?';answer=a*b*c;}break;
 case 'speed':if(v.length!==3||!inRange(a,5,[30,60,100,150,200][level])||!inRange(b,1,level*2+5)||!inRange(c,0,1))return null;if(c){prompt=a*b+' km in '+b+' h: speed (km/h)?';promptHi=a*b+' किमी '+b+' घंटे में: चाल (किमी/घंटा)?';answer=a;}else{prompt=a+' km/h for '+b+' h: distance (km)?';promptHi=a+' किमी/घंटा से '+b+' घंटे: दूरी (किमी)?';answer=a*b;}break;
 case 'remainder':if(v.length!==3||!inRange(a,2,level*10+8)||!inRange(b,1,cap)||!inRange(c,0,a-1))return null;prompt='Remainder of '+(a*b+c)+' ÷ '+a;promptHi=(a*b+c)+' ÷ '+a+' का शेषफल?';answer=c;break;
 default:return null;
 }
 if(!Number.isSafeInteger(answer)||answer<0||!prompt)return null;
 const rng=mathRandom(hashSeed(topic+prompt+answer));
 return {topic,prompt,promptHi,answer,options:options??alternatives(answer,rng),explanation:'Correct result: '+answer+'. Apply the relevant calculation rule.',explanationHi:'सही परिणाम: '+answer+'। संबंधित गणना नियम लगाएँ।'};
}
function nextFreshMathQuestion(config:MathConfig,index:number,level:MathLevel,seen:Set<string>):MathQuestion{
 const history=recentMathKeys(config.recentKeys);
 const ranks=new Map(history.map((key,i)=>[key,i]));
 const current=new Map([...seen].map((key,i)=>[key,i]));
 let best:MathQuestion|undefined,bestKey='',bestRank=Infinity;
 for(let retry=0;retry<=256;retry++){
  const q=makeMathQuestion(config.topic,level,retry===0?config.seed:config.seed^hashSeed('fresh:'+retry),index,true);
  const key=mathQuestionKey(q);
  const rank=current.has(key)?1001+current.get(key)!:ranks.get(key)??-1;
  if(rank<bestRank){best=q;bestKey=key;bestRank=rank;}
  if(rank===-1)break;
 }
 if(bestRank>=0&&config.version===4){
  for(const recipe of (config.apiRecipes??[]).slice(0,20)){
   if(recipe.level!==level||(config.topic!=='mixed'&&recipe.topic!==config.topic))continue;
   const q=mathRecipeQuestion(recipe);if(!q)continue;
   const key=mathQuestionKey(q);if(!current.has(key)&&!ranks.has(key)){best=q;bestKey=key;break;}
  }
 }
 // When the finite pool is exhausted, prefer an old item outside this round.
 // If necessary, choose the least recently displayed item in the current round.
 seen.delete(bestKey);seen.add(bestKey);return best!;
}
export function nextMathQuestion(config:MathConfig,index:number,correct:number,seen:Set<string>){
 const level=config.mode==='survival'?clampLevel(config.level+Math.floor(correct/5)):config.level;
 if((config.version===3||config.version===4)&&config.mode!=='daily')return nextFreshMathQuestion(config,index,level,seen);
 let q=makeMathQuestion(config.topic,level,config.seed,index);
 const key=(v:MathQuestion)=>v.topic+':'+v.prompt+(v.topic==='divisibility'?':'+v.options.slice().sort((a,b)=>a-b).join(','):'');
 for(let retry=1;retry<=80&&seen.has(key(q));retry++)q=makeMathQuestion(config.topic,level,config.seed^hashSeed('retry:'+retry),index);
 seen.add(key(q));return q;
}
export function replayMathRound(config:MathConfig,answers:unknown,seconds:number):MathAttempt|null{
 if(!Array.isArray(answers)||answers.length<1||answers.length>roundLimit(config.mode)||!Number.isFinite(seconds)||seconds<0||seconds>3600)return null;
 const seen=new Set<string>();const questionKeys:string[]=[];let correct=0,streak=0,bestStreak=0;const mistakes:MathAttempt['mistakes']={};
 for(let i=0;i<answers.length;i++){
  if(terminal(config.mode,i,correct)||!Number.isSafeInteger(answers[i])||Math.abs(answers[i])>999999999999)return null;
  const q=nextMathQuestion(config,i,correct,seen);questionKeys.push(mathQuestionKey(q));
  if((config.mode!=='mental'||q.topic==='divisibility')&&!q.options.includes(answers[i]))return null;
  const ok=Number(answers[i]===q.answer);correct+=ok;streak=ok?streak+1:0;bestStreak=Math.max(bestStreak,streak);
  const m=mistakes[q.topic]??{correct:0,total:0};mistakes[q.topic]={correct:m.correct+ok,total:m.total+1};
 }
 if(config.mode!=='rapid'&&!terminal(config.mode,answers.length,correct))return null;
 if(config.mode==='rapid'&&answers.length<200&&seconds<config.duration-1)return null;
 return {id:config.id,day:config.day,mode:config.mode,topic:config.topic,level:config.level,duration:config.duration,correct,total:answers.length,seconds:config.duration?Math.min(seconds,config.duration):seconds,bestStreak,mistakes,...((config.version===3||config.version===4)?{questionKeys}: {})};
}
export function mathXp(entries:MathAttempt[]){const days=new Set<string>();let xp=0;for(const a of [...entries].reverse()){if(a.mode==='daily'){if(days.has(a.day))continue;days.add(a.day);}xp+=a.verified&&Number.isInteger(a.xp)?a.xp!:a.correct*10;}return xp;}
