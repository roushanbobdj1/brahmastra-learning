import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,ArrowRight,BookOpen,Brain,Calculator,Check,ChevronDown,ChevronRight,Clock3,Flame,Gamepad2,Heart,Medal,RotateCcw,Sparkles,Star,Target,Timer,TrendingUp,Trophy,Zap} from 'lucide-react';
import {dayIn,addDays,supabase} from './api';
import {useUiLanguage} from './learnerLanguage';
import {playGameSound} from './gameSound';
import {mathLevels,mathTopics,nextMathQuestion,clampLevel,hashSeed,parseMathAnswer,summarizeMath,validMathAttempt,mathQuestionKey,recentMathKeys,type MathAttempt,type MathConfig,type MathLanguage,type MathLevel,type MathMode,type MathQuestion,type MathTopic} from './mathLogic';
import {mathTricks} from './mathTricks';
import './math-lab.css';
const LEVEL_HI=['शुरुआती','बुनियादी','मध्यम','उन्नत','विशेषज्ञ'];
const MODES=[
 {id:'rapid',en:'Rapid fire',hi:'तेज़ गणना',desc:'Beat the clock. Choose 30, 60 or 120 seconds.',descHi:'30, 60 या 120 सेकंड में सबसे अधिक सही उत्तर दें।',icon:Zap,tone:'sun',art:'⚡'},
 {id:'mental',en:'Mental maths',hi:'मानसिक गणित',desc:'Ten questions. Type answers without a calculator.',descHi:'बिना कैलकुलेटर दस प्रश्नों के उत्तर लिखें।',icon:Brain,tone:'mint',art:'✦'},
 {id:'record',en:'Beat your best',hi:'अपना रिकॉर्ड तोड़ें',desc:'Ten questions. Aim for a perfect score in record time.',descHi:'दस प्रश्नों में अपने पुराने रिकॉर्ड से तेज़ बनें।',icon:Timer,tone:'lilac',art:'⏱'},
 {id:'survival',en:'Survival run',hi:'सर्वाइवल रन',desc:'Three lives. Difficulty grows as you get answers right.',descHi:'तीन जीवन। सही उत्तरों से कठिनाई बढ़ती है।',icon:Heart,tone:'pink',art:'♥'},
 {id:'memory',en:'Memory sprint',hi:'याददाश्त स्प्रिंट',desc:'Recall tables, squares, cubes and roots.',descHi:'पहाड़े, वर्ग, घन और मूल याद करें।',icon:BookOpen,tone:'blue',art:'▦'},
 {id:'daily',en:'Daily challenge',hi:'आज की चुनौती',desc:'A fixed set of ten fresh questions each day.',descHi:'हर दिन दस नए प्रश्नों की निश्चित चुनौती।',icon:Trophy,tone:'peach',art:'★'},
] as const;
const MEMORY_TOPICS:MathTopic[]=['tables','squares','cubes','roots','cubeRoots'];
type View='play'|'tricks'|'memory'|'progress'|'rank';
type Translator=(en:string,hi:string)=>string;
type Config=MathConfig & {online?:boolean};
type RankRow={player:string;xp:number;rounds:number;is_you:boolean};
type Wrong={q:MathQuestion;given:number};
type RoundData={correct:number;total:number;streak:number;bestStreak:number;mistakes:MathAttempt['mistakes'];wrong:Wrong[]};
function emptyRound():RoundData{return {correct:0,total:0,streak:0,bestStreak:0,mistakes:{},wrong:[]};}
function readProgress(key:string){try{const value:unknown=JSON.parse(localStorage.getItem(key)??'[]');return Array.isArray(value)?value.filter(validMathAttempt).slice(0,500):[];}catch{return [];}}
function readQuestionHistory(key:string){try{return recentMathKeys(JSON.parse(localStorage.getItem(key+':questions-v3')??'[]'));}catch{return [];}}
function rememberQuestions(key:string,keys:string[]){try{localStorage.setItem(key+':questions-v3',JSON.stringify(recentMathKeys([...readQuestionHistory(key),...keys])));}catch{/* practice remains available */}}
function todayIn(_timezone:string){return dayIn('Asia/Kolkata');}
function readLanguage(key:string,fallback:MathLanguage){try{return localStorage.getItem(key)==='hi'?'hi':localStorage.getItem(key)==='en'?'en':fallback;}catch{return fallback;}}
function labelTopic(topic:MathTopic,t:Translator){const entry=mathTopics.find(x=>x[0]===topic)!;return t(entry[1],entry[2]);}
function Mascot({celebrate=false}:{celebrate?:boolean}){
 return <div className={'ml-mascot'+(celebrate?' ml-celebrate':'')} aria-hidden="true">
  <span className="ml-float ml-float-one">×</span><span className="ml-float ml-float-two">+</span><span className="ml-float ml-float-three">%</span><span className="ml-float ml-float-four">✦</span>
  <div className="ml-mascot-shadow"/><div className="ml-mascot-body"><div className="ml-mascot-screen"><i/><i/><b/></div><div className="ml-mascot-keys"><span>+</span><span>−</span><span>×</span><span>=</span></div><div className="ml-mascot-feet"/></div>
 </div>;
}
export function MathLab({userId,timezone}:{userId:string;timezone:string}){
 const planLanguage=useUiLanguage();
 const key='brahmastra-math-v1:'+userId;
 const [language,setLanguage]=useState<MathLanguage>(()=>readLanguage(key+':lang',planLanguage==='hi'?'hi':'en'));
 const t:Translator=(en,hi)=>language==='hi'?hi:en;
 const [entries,setEntries]=useState<MathAttempt[]>(()=>readProgress(key));
 const [today,setToday]=useState(()=>todayIn(timezone));
 const [view,setView]=useState<View>('play');
 const [level,setLevel]=useState<MathLevel>(0);
 const [topic,setTopic]=useState<MathTopic>('mixed');
 const [duration,setDuration]=useState(60);
 const [round,setRound]=useState<Config|null>(null);
 const [saveError,setSaveError]=useState(false);
 const [starting,setStarting]=useState(false);
 const startingRef=useRef(false);
 const [cloud,setCloud]=useState<'checking'|'online'|'offline'>('checking');
 const [cloudXP,setCloudXP]=useState(0);
 const [period,setPeriod]=useState<'day'|'week'|'month'>('week');
 const [rank,setRank]=useState<RankRow[]>([]);
 const [rankStatus,setRankStatus]=useState<'loading'|'ready'|'error'>('loading');
 const stats=useMemo(()=>summarizeMath(entries,today,level,topic),[entries,today,level,topic]);
 useEffect(()=>{const tick=()=>setToday(todayIn(timezone));const id=window.setInterval(tick,30000);window.addEventListener('focus',tick);return()=>{clearInterval(id);window.removeEventListener('focus',tick);};},[timezone]);
 useEffect(()=>{const change=(event:StorageEvent)=>{if(event.key===key)setEntries(readProgress(key));};window.addEventListener('storage',change);return()=>window.removeEventListener('storage',change);},[key]);
 useEffect(()=>{
  let active=true;
  async function sync(){
   if(!supabase){if(active)setCloud('offline');return;}
   try{
    const {data,error}=await supabase.rpc('math_history');
    if(!active)return;
    if(error||!data)throw new Error('Unavailable');
    const remote:MathAttempt[]=Array.isArray(data.entries)?data.entries.filter(validMathAttempt):[];
    const all=new Map<string,MathAttempt>();
    for(const a of [...readProgress(key),...remote])all.set(a.id,a);
    const merged=[...new Map([...remote,...readProgress(key)].map(a=>[a.id,all.get(a.id)!])).values()].sort((a,b)=>b.day.localeCompare(a.day)).slice(0,500);
    try{localStorage.setItem(key,JSON.stringify(merged));}catch{setSaveError(true);}
    rememberQuestions(key,[...remote.slice().reverse().flatMap(a=>recentMathKeys(a.questionKeys)),...readQuestionHistory(key)]);setEntries(merged);setCloudXP(Number(data.xp)||0);setCloud('online');
   }catch{if(active)setCloud('offline');}
  }
  void sync();window.addEventListener('online',sync);return()=>{active=false;window.removeEventListener('online',sync);};
 },[key]);
 useEffect(()=>{
  if(view!=='rank')return;
  let active=true;setRankStatus('loading');
  if(!supabase){setRankStatus('error');return;}
  supabase.rpc('math_rank',{p_period:period,p_level:level}).then(({data,error})=>{
   if(!active)return;if(error){setRankStatus('error');return;}setRank(data??[]);setRankStatus('ready');
  });
  return()=>{active=false;};
 },[view,period,level,cloudXP]);
 function switchLang(next:MathLanguage){setLanguage(next);try{localStorage.setItem(key+':lang',next);}catch{/* language still works */}}
 async function begin(mode:MathMode,override?:MathTopic,overrideLevel?:MathLevel){
  if(startingRef.current)return;startingRef.current=true;setStarting(true);
  const date=todayIn(timezone);setToday(date);let nextTopic=override??topic,nextLevel=overrideLevel??level;
  if(mode==='daily'){nextTopic='mixed';nextLevel=2;}
  else if(mode==='memory'&&!MEMORY_TOPICS.includes(nextTopic)){nextTopic='tables';}
  const min=mathTopics.find(x=>x[0]===nextTopic)?.[4]??0;nextLevel=clampLevel(Math.max(min,nextLevel));
  const id=typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const seed=mode==='daily'?hashSeed('math-daily-v2:'+date):hashSeed(id);
  let config:Config={id,day:date,mode,topic:nextTopic,level:nextLevel,duration:mode==='rapid'?duration:0,seed,version:3,recentKeys:mode==='daily'?[]:readQuestionHistory(key)};
  try{if(supabase&&navigator.onLine){
   const {data,error}=await supabase.functions.invoke('math-game',{body:{action:'start',mode,topic:config.topic,level:config.level,duration:config.duration,version:4},signal:AbortSignal.timeout(8000)});
   if(!error&&data?.config){config={...data.config,online:true};setCloud('online');}else setCloud('offline');
  }}catch{setCloud('offline');}finally{setStarting(false);startingRef.current=false;setRound(config);}
 }
 function saveLocal(attempt:MathAttempt){
  // Merge storage as well as state to avoid overwriting another tab's completed round.
  const all=new Map<string,MathAttempt>();for(const a of [...entries,...readProgress(key),attempt])all.set(a.id,a);
  const next=[attempt,...[...all.values()].filter(a=>a.id!==attempt.id)].slice(0,500);
  try{localStorage.setItem(key,JSON.stringify(next));}catch{setSaveError(true);}
  setEntries(next);
 }
 async function save(attempt:MathAttempt,answers:number[],online:boolean){
  saveLocal(attempt);
  if(!online||!supabase)return;
  try{
   const {data,error}=await supabase.functions.invoke('math-game',{body:{action:'finish',id:attempt.id,answers},signal:AbortSignal.timeout(12000)});
   if(error||!validMathAttempt(data?.attempt)||!data.attempt.verified)throw new Error('Not verified');
   saveLocal(data.attempt);setCloud('online');
   const history=await supabase.rpc('math_history');
   if(!history.error)setCloudXP(Number(history.data?.xp)||0);
  }catch{setCloud('offline');}
 }
 const recent=entries.filter(a=>a.mode!=='daily'&&a.total>=10&&a.topic===(stats.weak??topic)).slice(0,3);
 const coachLevel=recent.length<2?level:clampLevel(recent[0].level+(recent.every(a=>a.correct/a.total>=.9)?1:recent.every(a=>a.correct/a.total<.6)?-1:0));
 const dailyDone=entries.some(a=>a.day===today&&a.mode==='daily'&&a.total===10);
 const week=Array.from({length:7},(_,i)=>addDays(today,i-6));
 return <div className="math-lab" lang={language} data-testid="math-lab">
   <section className="ml-hero">
    <div className="ml-hero-copy"><div className="ml-brand"><span><Calculator size={15}/></span>{t('BRAHMASTRA MATH','ब्रह्मास्त्र गणित')}</div>
     <h1>{t('Math Speed Lab','गणित स्पीड लैब')}</h1><p>{t('Think faster. Get sharper. One calculation at a time.','तेज़ सोचें, सटीक गणना करें और रोज़ बेहतर बनें।')}</p>
     <div className="ml-language" role="group" aria-label={t('Math language','गणित की भाषा')}><button type="button" aria-pressed={language==='en'} onClick={()=>switchLang('en')}>English</button><button type="button" aria-pressed={language==='hi'} onClick={()=>switchLang('hi')}>हिन्दी</button></div>
    </div>
    <Mascot/>
   </section>
   {!round&&<><div className="ml-metrics">
    <div className="ml-stat ml-streak"><span className="ml-stat-icon"><Flame size={23} fill="currentColor"/></span><div><small>{t('Math streak','गणित स्ट्रीक')}</small><strong>{stats.streak} <em>{t('days','दिन')}</em></strong></div></div>
    <div className="ml-stat"><span className="ml-stat-icon ml-purple"><Star size={22} fill="currentColor"/></span><div><small>{t('Practice XP','अभ्यास अंक')}</small><strong>{stats.xp.toLocaleString()}</strong></div></div>
    <div className="ml-stat"><span className="ml-stat-icon ml-green"><Target size={22}/></span><div><small>{t('Accuracy','सटीकता')}</small><strong>{stats.total?stats.accuracy+'%':'—'}</strong></div></div>
    <div className="ml-stat"><span className="ml-stat-icon ml-blue-icon"><Trophy size={22}/></span><div><small>{t('Best 60s · selected level/topic','60 सेकंड रिकॉर्ड · चुना स्तर/विषय')}</small><strong>{stats.best||'—'}</strong></div></div>
   </div>
   <nav className="ml-tabs" aria-label={t('Math sections','गणित अनुभाग')}>{([
    ['play',Gamepad2,'Play','खेलें'],['tricks',Sparkles,'Tricks','तरकीबें'],['memory',Brain,'Memory','याद करें'],['progress',TrendingUp,'Progress','प्रगति'],['rank',Trophy,'Ranking','रैंकिंग']
   ] as const).map(([id,Icon,en,hi])=><button key={id} type="button" className={view===id?'ml-tab active':'ml-tab'} aria-current={view===id?'page':undefined} onClick={()=>setView(id)}><Icon size={19}/>{t(en,hi)}</button>)}</nav>
   <p className="ml-device-note" role="status">{cloud==='online'?t('Cloud connected · verified XP: ','क्लाउड जुड़ा है · सत्यापित अंक: ')+cloudXP.toLocaleString():cloud==='checking'?t('Connecting to math cloud…','गणित क्लाउड से जुड़ रहा है…'):t('Device practice · rounds are not ranked until verified online.','डिवाइस अभ्यास · ऑनलाइन सत्यापन के बिना रैंकिंग नहीं होगी।')}</p>
   {view==='play'&&<>
    <section className="ml-section ml-settings"><div className="ml-section-title"><div><h2>{t('Choose your level','अपना स्तर चुनें')}</h2><p>{t('Start easy or challenge yourself.','आसान से शुरू करें या खुद को चुनौती दें।')}</p></div><span className="ml-level-badge"><Medal size={17}/>{t(mathLevels[level],LEVEL_HI[level])}</span></div>
      <div className="ml-levels" role="group" aria-label={t('Difficulty','कठिनाई')}>{mathLevels.map((name,i)=><button key={name} type="button" aria-pressed={level===i} onClick={()=>{const next=clampLevel(i);setLevel(next);if((mathTopics.find(x=>x[0]===topic)?.[4]??0)>next)setTopic('mixed');}}><span>{i+1}</span>{t(name,LEVEL_HI[i])}</button>)}</div>
      <div className="ml-controls"><label>{t('Calculation topic','गणना विषय')}<select aria-label={t('Calculation topic','गणना विषय')} value={topic} onChange={e=>setTopic(e.target.value as MathTopic)}>{mathTopics.map(([id,en,hi,mark,min])=><option key={id} value={id} disabled={min>level}>{mark} · {t(en,hi)}{min>level?' — '+t(mathLevels[min],LEVEL_HI[min]):''}</option>)}</select></label>
      <fieldset><legend>{t('Rapid timer','तेज़ गणना समय')}</legend><div className="ml-time-options">{[30,60,120].map(n=><button type="button" key={n} aria-pressed={n===duration} onClick={()=>setDuration(n)}>{n}s</button>)}</div></fieldset></div>
    </section>
    <section className="ml-section"><div className="ml-section-title"><div><h2>{t('Let’s play!','आइए खेलें!')}</h2><p>{t('Pick a challenge and build your speed.','चुनौती चुनें और अपनी गति बढ़ाएँ।')}</p></div></div>
    <div className="ml-games">{MODES.map(mode=><button className={'ml-game ml-'+mode.tone} key={mode.id} type="button" disabled={starting} onClick={()=>begin(mode.id)}>
      <span className="ml-game-sticker" aria-hidden="true"><mode.icon size={31} strokeWidth={2.6}/><i>✦</i></span>
      <span className="ml-game-copy"><strong>{t(mode.en,mode.hi)}</strong><span>{t(mode.desc,mode.descHi)}</span>{mode.id==='daily'&&dailyDone&&<small className="ml-done"><Check size={15}/>{t('Completed today','आज पूरा किया')}</small>}</span>
      <span className="ml-play-arrow"><ArrowRight size={19}/></span></button>)}</div></section>
    <section className="ml-coach"><span className="ml-coach-icon"><Sparkles size={26}/></span><div><h2>{t('Your smart coach','आपका स्मार्ट कोच')}</h2><p>{stats.weak?t('Let’s strengthen '+labelTopic(stats.weak,t)+'. Your recent accuracy suggests more practice here.',''+labelTopic(stats.weak,t)+' में थोड़ा और अभ्यास आपकी सटीकता बढ़ा सकता है।'):stats.total?t('Keep a balanced practice routine. Aim for 90% accuracy before chasing speed.','पहले 90% सटीकता का लक्ष्य रखें, फिर गति बढ़ाएँ।'):t('Finish a few rounds and I’ll recommend topics based on your accuracy.','कुछ राउंड पूरे करें, फिर आपकी सटीकता के आधार पर विषय सुझाए जाएँगे।')}</p></div><button type="button" onClick={()=>begin('mental',stats.weak??topic,coachLevel)}>{t('Practice now','अभ्यास करें')}<ChevronRight size={17}/></button></section>
   </>}
   {view==='tricks'&&<Tricks t={t} start={q=>begin('mental',q)}/>}
   {view==='memory'&&<MemoryTrainer t={t} start={q=>begin('memory',q)}/>}
   {view==='progress'&&<section className="ml-section ml-progress"><div className="ml-section-title"><div><h2>{t('Your math journey','आपकी गणित यात्रा')}</h2><p>{t('Every completed round moves you forward.','हर पूरा राउंड आपको आगे बढ़ाता है।')}</p></div></div>
    <div className="ml-week">{week.map(day=><div key={day}><span>{new Intl.DateTimeFormat(language==='hi'?'hi-IN':'en',{weekday:'short',timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'))}</span><i data-done={stats.days.has(day)} data-today={today===day}>{stats.days.has(day)?<Check size={19}/>:day.slice(-2)}</i></div>)}</div>
    <div className="ml-progress-grid"><div><small>{t('Questions solved','हल किए सवाल')}</small><strong>{stats.total}</strong></div><div><small>{t('Correct answers','सही उत्तर')}</small><strong>{stats.correct}</strong></div><div><small>{t('Average round time / answer','प्रति उत्तर औसत राउंड समय')}</small><strong>{stats.total?stats.average.toFixed(1)+'s':'—'}</strong></div></div>
    <h3>{t('Recent rounds','हाल के राउंड')}</h3>{entries.length===0?<p className="ml-empty">{t('No rounds yet. Play your first game!','अभी कोई राउंड नहीं है। पहला खेल शुरू करें!')}</p>:<div className="ml-history">{entries.slice(0,15).map(a=><div key={a.id}><span><strong>{t(MODES.find(x=>x.id===a.mode)!.en,MODES.find(x=>x.id===a.mode)!.hi)}</strong><small>{a.day} · {a.verified?t('Verified','सत्यापित'):t('Device','डिवाइस')} · {labelTopic(a.topic,t)} · {t(mathLevels[a.level],LEVEL_HI[a.level])}</small></span><span><strong>{a.correct}/{a.total}</strong><small>{Math.round(a.seconds)}s</small></span></div>)}</div>}
    <p className="ml-device-note">{t('Verified rounds sync across devices. Older and offline rounds remain on this device.','सत्यापित राउंड सभी डिवाइस पर सिंक होते हैं। पुराने और ऑफलाइन राउंड इसी डिवाइस पर रहते हैं।')}</p></section>}
   {view==='rank'&&<section className="ml-section ml-progress"><div className="ml-section-title"><div><h2>{t('Math leaderboard','गणित लीडरबोर्ड')}</h2><p>{t('Only verified XP from learners who enable leaderboard sharing.','केवल लीडरबोर्ड साझा करने वाले शिक्षार्थियों के सत्यापित अंक।')}</p></div></div>
    <div className="ml-controls"><label>{t('Level','स्तर')}<select value={level} onChange={e=>{const next=clampLevel(Number(e.target.value));setLevel(next);if((mathTopics.find(x=>x[0]===topic)?.[4]??0)>next)setTopic('mixed');}}>{mathLevels.map((name,i)=><option key={name} value={i}>{t(name,LEVEL_HI[i])}</option>)}</select></label><label>{t('Period','अवधि')}<select value={period} onChange={e=>setPeriod(e.target.value as typeof period)}><option value="day">{t('Today','आज')}</option><option value="week">{t('This week','इस सप्ताह')}</option><option value="month">{t('This month','इस महीने')}</option></select></label></div>
    {rankStatus==='loading'?<p role="status">{t('Loading ranking…','रैंकिंग लोड हो रही है…')}</p>:rankStatus==='error'?<p role="status">{t('Ranking is unavailable.','रैंकिंग उपलब्ध नहीं है।')}</p>:!rank.length?<p>{t('No verified scores yet.','अभी कोई सत्यापित स्कोर नहीं है।')}</p>:<div className="ml-history">{rank.map((r,i)=><div key={r.player}><span><strong>{i+1}. {r.is_you?t('You','आप'):r.player}</strong><small>{r.rounds} {t('rounds','राउंड')}</small></span><strong>{r.xp} XP</strong></div>)}</div>}
   </section>}
   </>}
   {round&&<MathRound key={round.id} config={round} language={language} t={t} history={entries} historyKey={key} save={save} back={()=>setRound(null)} again={()=>begin(round.mode,round.topic,round.level)}/>}
   <p className="ml-device-note">{t('Math scores are separate from your language-learning progress.','गणित के अंक भाषा-अभ्यास की प्रगति से अलग हैं।')}</p>
   {saveError&&<p className="ml-warning" role="alert">{t('Device storage is unavailable. This session’s progress may not persist after reload.','डिवाइस स्टोरेज उपलब्ध नहीं है। पेज दोबारा खोलने पर प्रगति सुरक्षित न रहे।')}</p>}
 </div>;
}
function MathRound({config,language,t,history,historyKey,save,back,again}:{config:Config;language:MathLanguage;t:Translator;history:MathAttempt[];historyKey:string;save:(attempt:MathAttempt,answers:number[],online:boolean)=>void;back:()=>void;again:()=>void}){
 const limit=config.mode==='rapid'?200:config.mode==='survival'?50:config.mode==='memory'?12:10;
 const [data,setData]=useState<RoundData>(emptyRound);
 const dataRef=useRef(data);
 const started=useRef(Date.now());
 const ended=useRef(false);
 const locked=useRef(false);
 const advanceTimer=useRef<number|undefined>(undefined);
 const [index,setIndex]=useState(0);
 const indexRef=useRef(0);
 const seen=useRef(new Set<string>());
 const answers=useRef<number[]>([]);
 const [currentLevel,setCurrentLevel]=useState(config.level);
 const [question,setQuestion]=useState(()=>nextMathQuestion(config,0,0,new Set<string>()));
 useEffect(()=>{rememberQuestions(historyKey,[mathQuestionKey(question)]);},[historyKey,question]);
 const [remaining,setRemaining]=useState(config.duration);
 const [elapsed,setElapsed]=useState(0);
 const [input,setInput]=useState('');
 const [feedback,setFeedback]=useState<{correct:boolean;answer:number;detail:string}|null>(null);
 const [result,setResult]=useState<MathAttempt|null>(null);
 const [done,setDone]=useState(false);
 const [exit,setExit]=useState(false);
 const typed=config.mode==='mental'&&question.topic!=='divisibility';
 const mode=MODES.find(m=>m.id===config.mode)!;
 const remainingLives=Math.max(0,3-(data.total-data.correct));
 const [personalBest]=useState(()=>history.filter(a=>a.mode==='record'&&a.topic===config.topic&&a.level===config.level&&a.correct===10&&a.total===10).reduce((m,a)=>Math.min(m,a.seconds),Infinity));
 const currentFeedback=feedback;
 function finish(){
  if(ended.current)return;ended.current=true;locked.current=true;if(advanceTimer.current)clearTimeout(advanceTimer.current);
  const state=dataRef.current, seconds=Math.min(86400,Math.max(0,(Date.now()-started.current)/1000),config.duration||86400);
  setDone(true);setExit(false);
  if(!state.total)return;
  const attempt:MathAttempt={id:config.id,day:config.day,mode:config.mode,level:config.level,topic:config.topic,duration:config.duration,correct:state.correct,total:state.total,seconds,bestStreak:state.bestStreak,mistakes:state.mistakes};
  setResult(attempt);save(attempt,[...answers.current],!!config.online);
 }
 const finishRef=useRef(finish);finishRef.current=finish;
 useEffect(()=>{const tick=()=>{if(ended.current)return;const seconds=(Date.now()-started.current)/1000;setElapsed(Math.floor(seconds));if(config.duration){const left=Math.max(0,Math.ceil(config.duration-seconds));setRemaining(left);if(seconds>=config.duration)finishRef.current();}};const timer=window.setInterval(tick,100);document.addEventListener('visibilitychange',tick);return()=>{clearInterval(timer);if(advanceTimer.current)clearTimeout(advanceTimer.current);document.removeEventListener('visibilitychange',tick);};},[config.duration]);
 function next(){
  if(ended.current||!locked.current)return;
  if(dataRef.current.total>=limit||(config.mode==='survival'&&dataRef.current.total-dataRef.current.correct>=3)){finish();return;}
  const nextIndex=indexRef.current+1;
  const difficulty=config.mode==='survival'?clampLevel(config.level+Math.floor(dataRef.current.correct/5)):config.level;
  if(nextIndex===1)nextMathQuestion(config,0,0,seen.current);
  const candidate=nextMathQuestion(config,nextIndex,dataRef.current.correct,seen.current);
  indexRef.current=nextIndex;setIndex(nextIndex);setCurrentLevel(difficulty);setQuestion(candidate);setInput('');setFeedback(null);locked.current=false;
 }
 function answer(value:number){
  if(ended.current||locked.current||exit||index!==indexRef.current)return;
  if(config.duration&&(Date.now()-started.current)/1000>=config.duration){finish();return;}
  locked.current=true;answers.current.push(value);
  const old=dataRef.current,correct=value===question.answer,topicStats=old.mistakes[question.topic]??{correct:0,total:0},streak=correct?old.streak+1:0;
  const updated:RoundData={correct:old.correct+Number(correct),total:old.total+1,streak,bestStreak:Math.max(old.bestStreak,streak),mistakes:{...old.mistakes,[question.topic]:{correct:topicStats.correct+Number(correct),total:topicStats.total+1}},wrong:correct?old.wrong:[...old.wrong,{q:question,given:value}].slice(-20)};
  dataRef.current=updated;setData(updated);
  setFeedback({correct,answer:question.answer,detail:language==='hi'?question.explanationHi:question.explanation});playGameSound(correct?(streak>0&&streak%5===0?'combo':'correct'):'wrong');
  if(config.mode==='rapid'||config.mode==='record'){advanceTimer.current=window.setTimeout(next,260);}
 }
 function submit(e:FormEvent){e.preventDefault();const value=parseMathAnswer(input);if(value!==null)answer(value);}
 if(done)return <section className="ml-section ml-results" data-testid="math-result">
  <Mascot celebrate/><h2>{result?t('Round complete!','राउंड पूरा!'):t('Time is up!','समय पूरा!')}</h2><p>{result?t('Great effort. Keep stacking those wins.','बहुत बढ़िया! रोज़ थोड़ा और बेहतर बनें।'):t('No answers submitted. Try another round.','कोई उत्तर नहीं दिया गया। फिर से खेलें।')}</p>
  {result&&<><div className="ml-result-score">{result.correct}<span> / {result.total}</span></div><div className="ml-result-metrics"><div><strong>{Math.round(result.correct/result.total*100)}%</strong>{t('Accuracy','सटीकता')}</div><div><strong>{result.bestStreak}</strong>{t('Best answer streak','लगातार सही उत्तर')}</div><div><strong>+{config.mode==='daily'&&history.some(a=>a.id!==config.id&&a.mode==='daily'&&a.day===config.day)?0:result.correct*10}</strong>{t('Practice XP','अभ्यास अंक')}</div></div>{config.mode==='record'&&result.correct===10&&result.total===10&&<p className="ml-result-record"><Trophy size={19}/>{result.seconds<personalBest?t('New personal record!','नया व्यक्तिगत रिकॉर्ड!'):t('Ten out of ten!','दस में से दस!')} {result.seconds.toFixed(1)}s</p>}</>}
  <div className="ml-result-actions"><button className="ml-primary" type="button" onClick={again}><RotateCcw size={19}/>{t('Play again','फिर खेलें')}</button><button className="ml-secondary" type="button" onClick={back}>{t('All games','सभी खेल')}</button></div>
  {!!data.wrong.length&&<div className="ml-mistakes"><h3>{t('Learn from mistakes','गलतियों से सीखें')}</h3>{data.wrong.map(({q,given},i)=><article key={i}><strong>{language==='hi'?(q.promptHi??q.prompt):q.prompt}</strong><span>{t('Your answer','आपका उत्तर')}: {given} · {t('Correct','सही')}: {q.answer}</span><p>{language==='hi'?q.explanationHi:q.explanation}</p></article>)}</div>}
 </section>;
 return <section className="ml-section ml-round" data-testid="math-round">
  <div className="ml-round-top"><button type="button" className="ml-back" onClick={()=>setExit(!exit)}><ArrowLeft size={19}/>{t('Exit','बाहर')}</button><span className="ml-level-badge"><mode.icon size={17}/>{t(mode.en,mode.hi)}</span><span className="ml-round-clock" aria-label={t('Time','समय')} data-low={config.duration>0&&remaining<=10}><Clock3 size={19}/>{config.duration?remaining:elapsed}s</span></div>
  {exit&&<div className="ml-exit" role="alert"><p>{t('Leave this round? Unfinished work will not be saved. The timer keeps running.','राउंड छोड़ें? अधूरा अभ्यास सुरक्षित नहीं होगा। समय चलता रहेगा।')}</p><button type="button" className="ml-secondary" onClick={()=>setExit(false)}>{t('Continue','जारी रखें')}</button><button type="button" className="ml-primary" onClick={back}>{t('Leave','छोड़ें')}</button></div>}
  <p className="ml-device-note">{config.online?t('Online round · score verified on completion','ऑनलाइन राउंड · पूरा होने पर स्कोर सत्यापित होगा'):t('Device-only practice · no ranked XP','डिवाइस अभ्यास · रैंकिंग अंक नहीं')}</p>
  <div className="ml-round-progress"><div style={{width:(config.duration?remaining/config.duration:Math.min(1,data.total/limit))*100+'%'}}/></div>
  <div className="ml-round-hud"><span><Target size={18}/>{data.correct}/{data.total}</span><span><Flame fill="currentColor" size={19}/>{data.streak} {t('streak','स्ट्रीक')}</span>{config.mode==='survival'&&<span aria-label={t('Lives','जीवन')}>{Array.from({length:3},(_,i)=><Heart key={i} size={19} fill={i<remainingLives?'currentColor':'none'}/>)}</span>}{config.mode==='record'&&Number.isFinite(personalBest)&&<span><Trophy size={18}/>{personalBest.toFixed(1)}s</span>}</div>
  <div className="ml-question"><small>{labelTopic(question.topic,t)} · {t(mathLevels[currentLevel],LEVEL_HI[currentLevel])}</small><h2 data-testid="math-question">{language==='hi'?(question.promptHi??question.prompt):question.prompt}</h2></div>
  {typed?<form className="ml-answer-form" onSubmit={submit}><label htmlFor="math-answer">{t('Your answer','अपना उत्तर लिखें')}</label><input id="math-answer" inputMode="numeric" autoComplete="off" value={input} disabled={!!feedback||exit} onChange={e=>setInput(e.target.value)} placeholder="0"/><button type="submit" className="ml-primary" disabled={parseMathAnswer(input)===null||!!feedback||exit}>{t('Check answer','उत्तर जाँचें')}<ArrowRight size={20}/></button></form>:<div className="ml-options">{question.options.map(option=><button data-testid="math-option" type="button" key={option} disabled={!!feedback||exit} onClick={()=>answer(option)} data-correct={feedback&&option===feedback.answer?'true':undefined}>{option.toLocaleString('en-IN')}</button>)}</div>}
  <div className="ml-feedback" aria-live="polite">{currentFeedback&&<div data-verdict={currentFeedback.correct?'correct':'wrong'}><strong>{currentFeedback.correct?t('Correct!','सही!'):t('Correct answer: ','सही उत्तर: ')+currentFeedback.answer}</strong>{config.mode!=='rapid'&&config.mode!=='record'&&<p>{language==='hi'?question.explanationHi:question.explanation}</p>}</div>}</div>
  {config.mode!=='rapid'&&config.mode!=='record'&&feedback&&<button type="button" className="ml-primary ml-next" disabled={exit} onClick={next}>{data.total>=limit||(config.mode==='survival'&&remainingLives===0)?t('See results','परिणाम देखें'):t('Next question','अगला प्रश्न')}<ArrowRight size={20}/></button>}
  <p className="ml-round-note">{(config.mode==='rapid'||config.mode==='record')?t('Choose quickly. The next question appears automatically.','जल्दी चुनें। अगला सवाल अपने आप आएगा।'):t('Accuracy first. Use the feedback to learn a faster method.','पहले सटीकता। प्रतिक्रिया से तेज़ तरीका सीखें।')}</p>
 </section>;
}
function Tricks({t,start}:{t:Translator;start:(topic:MathTopic)=>void}){
 const [opened,setOpened]=useState('square5');
 const [filter,setFilter]=useState('');
 const items=mathTricks.filter(trick=>!filter||[trick.title,trick.hi,trick.example].some(s=>s.toLowerCase().includes(filter.toLowerCase().trim())));
 return <section className="ml-section"><div className="ml-section-title"><div><h2>{t('Shortcut school','शॉर्टकट स्कूल')}</h2><p>{t('Learn the method, then put it into practice.','पहले तरीका सीखें, फिर अभ्यास करें।')}</p></div><span className="ml-level-badge">{mathTricks.length} {t('tricks','तरकीबें')}</span></div>
  <input className="ml-search" type="search" aria-label={t('Find a trick','तरकीब खोजें')} placeholder={t('Search tricks…','तरकीब खोजें…')} value={filter} onChange={e=>setFilter(e.target.value)}/>
  <div className="ml-tricks">{items.map(item=><article className="ml-trick" key={item.id}><button type="button" aria-expanded={opened===item.id} onClick={()=>setOpened(opened===item.id?'':item.id)}><span className="ml-trick-icon"><Sparkles size={20}/></span><span><strong>{t(item.title,item.hi)}</strong><small>{item.example}</small></span><ChevronDown size={19}/></button>{opened===item.id&&<div className="ml-trick-detail"><div className="ml-trick-example">{item.example}<ArrowRight size={20}/><strong>{item.result}</strong></div><ol>{(t('en','hi')==='en'?item.steps:item.stepsHi).map((step,i)=><li key={i}>{step}</li>)}</ol><button className="ml-primary" type="button" onClick={()=>start(item.topic)}>{t('Practise this topic','इस विषय का अभ्यास करें')}<ArrowRight size={18}/></button></div>}</article>)}</div>{!items.length&&<p className="ml-empty">{t('No matching tricks.','कोई मिलती-जुलती तरकीब नहीं मिली।')}</p>}
 </section>;
}
function MemoryTrainer({t,start}:{t:Translator;start:(topic:MathTopic)=>void}){
 const [kind,setKind]=useState<'tables'|'squares'|'cubes'>('tables');
 const [number,setNumber]=useState(12);
 const [page,setPage]=useState(0);
 const [reveal,setReveal]=useState(false);
 const [flipped,setFlipped]=useState<number[]>([]);
 const max=kind==='squares'?100:30;
 const values=kind==='tables'?Array.from({length:12},(_,i)=>i+1):Array.from({length:Math.min(12,max-page*12)},(_,i)=>page*12+i+1);
 const reset=()=>{setFlipped([]);setReveal(false);};
 return <section className="ml-section"><div className="ml-section-title"><div><h2>{t('Memory trainer','याददाश्त ट्रेनर')}</h2><p>{t('Tap a card to reveal the answer. Recall it before flipping.','उत्तर देखने के लिए कार्ड दबाएँ। पहले स्वयं याद करें।')}</p></div></div>
 <div className="ml-time-options ml-memory-tabs">{(['tables','squares','cubes'] as const).map(m=><button key={m} type="button" aria-pressed={kind===m} onClick={()=>{setKind(m);setPage(0);reset();}}>{labelTopic(m,t)}</button>)}</div>
 <div className="ml-memory-tools">{kind==='tables'?<label>{t('Times table','पहाड़ा')}<select value={number} onChange={e=>{setNumber(Number(e.target.value));reset();}}>{Array.from({length:50},(_,i)=><option value={i+1} key={i+1}>{i+1}</option>)}</select></label>:<div className="ml-page-controls"><button type="button" disabled={page===0} onClick={()=>{setPage(p=>p-1);reset();}}><ArrowLeft size={19}/></button><span>{page*12+1}–{Math.min(max,(page+1)*12)}</span><button type="button" disabled={(page+1)*12>=max} onClick={()=>{setPage(p=>p+1);reset();}}><ArrowRight size={19}/></button></div>}<button className="ml-secondary" type="button" onClick={()=>{setReveal(!reveal);setFlipped([]);}}>{reveal?t('Hide answers','उत्तर छिपाएँ'):t('Reveal all','सभी उत्तर देखें')}</button></div>
 <div className="ml-memory-grid">{values.map(value=>{const visible=reveal||flipped.includes(value),answer=kind==='tables'?number*value:kind==='squares'?value**2:value**3;return <button type="button" aria-pressed={visible} key={value} onClick={()=>{if(reveal){setReveal(false);setFlipped([]);}else setFlipped(f=>f.includes(value)?f.filter(x=>x!==value):[...f,value]);}}><span>{kind==='tables'?number+' × '+value:value+(kind==='squares'?'²':'³')}</span><strong>{visible?answer:'?'}</strong></button>;})}</div>
 <button className="ml-primary ml-next" type="button" onClick={()=>start(kind)}>{t('Test your memory','याददाश्त की परीक्षा')}<ArrowRight size={19}/></button></section>;
}
