// Browser regression checks for the built app, using isolated test data only.
// No real Supabase credentials or production mutations.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import { createRequire } from 'node:module';
const require = createRequire(process.env.BROWSER_SMOKE_MODULE_ROOT + '/package.json');
const { chromium, webkit, devices } = require('playwright-core');
const mathSource=await readFile(new URL('../supabase/functions/_shared/math-engine.ts',import.meta.url),'utf8');
const mathJs=ts.transpileModule(mathSource,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {replayMathRound}=await import('data:text/javascript;base64,'+Buffer.from(mathJs).toString('base64'));
const engine=process.env.BROWSER_ENGINE==='webkit'?'webkit':'chromium';
const levelSmoke=process.env.LEVEL_PATH_SMOKE==='true';
const base = 'http://127.0.0.1:4173';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'inherit'});
let browser;
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
const today = '2026-12-16';
const user = {id:'e0000000-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',email:'ui-fixture@example.test',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const tokenPart = object => Buffer.from(JSON.stringify(object)).toString('base64url');
const expiry = Math.floor(Date.now()/1000)+3600;
const session={access_token:tokenPart({alg:'HS256',typ:'JWT'})+'.'+tokenPart({sub:user.id,role:'authenticated',exp:expiry})+'.fixture',refresh_token:'fixture-refresh',token_type:'bearer',expires_in:3600,expires_at:expiry,user};
const plan={display_name:'UI Learner',language:'both',knowledge:'both',start_level:'Beginner',target_level:'Master',target_days:90,minutes:20,leaderboard:true,created_at:'2026-12-01T00:00:00Z',theme:'violet'};
const vocabulary=[
  {id:'a',en:'observe',hi:'देखना',example:'Observe the clouds.',level:'Beginner'},
  {id:'b',en:'request',hi:'अनुरोध',example:'Write a clear request.',level:'Beginner'},
  {id:'c',en:'confirm',hi:'पुष्टि',example:'Confirm the meeting time.',level:'Beginner'},
  {id:'d',en:'compare',hi:'तुलना',example:'Compare the two books.',level:'Foundation'},
  {id:'e',en:'evidence',hi:'प्रमाण',example:'Use reliable evidence.',level:'Foundation'},
];
const overview={placed:true,step:2,level:'Beginner',today,last_advanced:'2026-12-15',learning_day:2,completed_days:1,placement:null,attempt:null,pace:{minutes:20,daily_steps:2,passed_today:0,remaining_steps:2,carry_minutes:0,next_mastery:false,locked:false,estimated_days:75}};
const top=(kind)=>[
  {position:1,name:kind==='daily_quiz'?'Quiz Champion':'News Champion',score:10,total:10,seconds:50,mine:false},
  {position:2,name:'Second Learner',score:10,total:10,seconds:65,mine:false},
  {position:3,name:'Third Learner',score:9,total:10,seconds:40,mine:false}
];
const myEntry={position:4,name:'UI Learner',score:8,total:10,seconds:70,mine:true};
async function waitVisible(locator){await locator.waitFor({state:'visible',timeout:18000});}
async function fit(page,label){
  const widths=await page.evaluate(()=>({document:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));
  assert(widths.document<=widths.viewport+3,label+' horizontal overflow '+JSON.stringify(widths));
}
async function fixtureContext(width,height,completed=false,displayLanguage=plan.language,mixedFixture=false,goalState='ready',authGuest=false,adminFixture=false){
  const context=await browser.newContext({...(width<800?devices[engine==='webkit'?'iPhone 13':'Pixel 5']:{}),viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  const requested=[];
  let adminStudents=100,onlineLearners=3;
  const liveChannels=new Map();let sequence=0;
  // Mock Phoenix/Supabase Realtime frames, not browser custom events. No production socket.
  await context.routeWebSocket(/\/realtime\/v1\/websocket/,socket=>{
    socket.onMessage(raw=>{
      if(typeof raw!=='string')return;
      const m=JSON.parse(raw),array=Array.isArray(m);
      const [join,ref,topic,event,payload]=array?m:[m.join_ref,m.ref,m.topic,m.event,m.payload];
      const send=(e,p,r=ref)=>socket.send(JSON.stringify(array?[join,r,topic,e,p]:{join_ref:join,ref:r,topic,event:e,payload:p}));
      if(event==='phx_join'){
        const changes=(payload.config?.postgres_changes??[]).map(c=>({...c,id:++sequence}));
        liveChannels.set(topic,{changes,send});
        send('phx_reply',{status:'ok',response:{postgres_changes:changes}});
      }else if(event==='phx_leave'){liveChannels.delete(topic);send('phx_reply',{status:'ok',response:{}});}
      else if(event==='heartbeat')send('phx_reply',{status:'ok',response:{}});
    });
  });
  function emitSignal(scope,owner=null,kind='progress'){
    const row={id:'00000000-0000-4000-8000-000000000009',scope,owner_id:owner,kind,version:++sequence,changed_at:new Date().toISOString()};
    for(const {changes,send} of liveChannels.values()){
      const ids=changes.filter(c=>c.event==='UPDATE'&&(!c.filter||c.filter==='scope=eq.'+scope||c.filter==='owner_id=eq.'+owner)).map(c=>c.id);
      if(ids.length)send('postgres_changes',{ids,data:{schema:'public',table:'app_live_signals',commit_timestamp:new Date().toISOString(),type:'UPDATE',errors:null,columns:[{name:'id',type:'uuid'},{name:'scope',type:'text'},{name:'owner_id',type:'uuid'},{name:'kind',type:'text'},{name:'version',type:'int8'},{name:'changed_at',type:'timestamptz'}],record:row,old_record:{id:row.id}}},null);
    }
  }
  let reviewed=false;
  let savedPlan={...plan,language:displayLanguage};
  let activeOverview=completed?{...structuredClone(overview),step:151,level:'Complete',learning_day:150,completed_days:150,pace:{...overview.pace,remaining_steps:0,estimated_days:0}}:structuredClone(overview);
  if(goalState==='done')activeOverview={...activeOverview,last_advanced:today,pace:{...activeOverview.pace,passed_today:2,remaining_steps:0}};
  if(goalState==='partial')activeOverview={...activeOverview,last_advanced:today,pace:{...activeOverview.pace,passed_today:1,remaining_steps:1}};
  let certificate=null,masterSessions={},masterSeq=0;
  const masterHub=()=>({today,week:'2026-12-14',certificate,daily:masterSessions.daily??null,challenge:masterSessions.challenge??null,revision:Object.values(masterSessions).filter(a=>a.kind==='revision').map(a=>({level_end:a.level_end,finished:a.finished,score:a.score,total:a.total})),recent:Object.values(masterSessions).filter(a=>a.kind!=='revision'&&a.finished).map(a=>({kind:a.kind,scope:a.scope,score:a.score,total:a.total,passed:a.passed}))});
  const hindiItems=[{id:'perf-hi-a',type:'mcq',language:'hi',prompt:'सही शब्द चुनें — मूल प्रश्न',options:['पुस्तक','घर','पेड़','जल']},{id:'perf-hi-b',type:'mcq',language:'hi',prompt:'दूसरा मूल प्रश्न',options:['जल','घर','पेड़','पुस्तक']}];
  const englishItems=[{id:'perf-a',type:'mcq',language:'en',prompt:'Choose the verb for this practice',options:['go','book','sun','table']},{id:'perf-b',type:'mcq',language:'en',prompt:'Choose another verb',options:['run','book','sun','table']}];
  const practiceItems=displayLanguage==='hi'?hindiItems:displayLanguage==='both'&&mixedFixture?[englishItems[0],hindiItems[1]]:englishItems;
  let levelSequence=0;
  const levelAnswers=[],levelHistory=[];
  const levelOverview={level:1,ownerDraftRelease:true,attemptSize:10,category:'Beginner',categoryLevel:1,entryGrade:'Beginner',ready:true,masterPlus:false,assessment:'practice',curriculum:{en:{topic:'English fixture lesson',rule:'Use verbs.',example:'I go.',objective:'Practice verbs.'},hi:{topic:'हिन्दी अभ्यास पाठ',rule:'क्रिया पहचानें।',example:'मैं जाता हूँ।',objective:'क्रिया सीखें।'}},generationStatus:'ready',nextLevel:2,nextReady:true,mappedLevel:1,stats:{passed:0,answered:0,accuracy:null},weakTopics:[],attempt:null};
  const levelDashboard=()=>({overview:levelOverview,today,streak:0,passedToday:levelOverview.stats.passed,answeredToday:levelOverview.stats.answered,history:levelHistory});
  const mathRounds=new Map(),mathEntries=[];
  let newsAnswers={};
  const newsQuestions=Array.from({length:10},(_,i)=>({id:i+1,en:{question:'Sample news '+(i+1),options:['A','B','C','D']},hi:{question:'Sample news '+(i+1),options:['A','B','C','D']},sourceUrl:'https://example.test',sourceTitle:'Fixture',sourcePublishedOn:today}));
  if(!authGuest)await context.addInitScript(value=>localStorage.setItem('sb-smoke-test-auth-token',JSON.stringify(value)),session);
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===base)return route.continue();
    if(url.hostname!=='smoke-test.supabase.co')return route.abort();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS,HEAD','access-control-expose-headers':'content-range','content-type':'application/json'};
    if(req.method()==='OPTIONS')return route.fulfill({status:200,headers,body:''});
    const key=url.pathname.split('/').at(-1);
    requested.push(key);
    let payload;
    if(url.pathname==='/auth/v1/otp'){assert(authGuest);assert.equal(req.postDataJSON().email,user.email);payload={};}
    else if(url.pathname==='/auth/v1/verify'){assert(authGuest);const body=req.postDataJSON();assert.equal(body.email,user.email);assert.equal(body.type,'email');if(body.token!=='123456')return route.fulfill({status:403,headers,body:JSON.stringify({code:'otp_expired',msg:'Invalid verification code'})});payload=session;}
    else if(url.pathname==='/auth/v1/user')payload=user;
    else if(key==='math_history')payload={entries:mathEntries,xp:mathEntries.reduce((sum,a)=>sum+a.xp,0)};
    else if(key==='math_rank')payload=mathEntries.length?[{player:'Player TEST',xp:100,rounds:1,is_you:true}]:[];
    else if(key==='math-game'){
      const body=req.postDataJSON();
      if(body.action==='start'){
        const id='00000000-0000-4000-8000-'+String(mathRounds.size+1).padStart(12,'0');
        const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
        const config={id,day,mode:body.mode,topic:body.topic,level:body.level,duration:body.duration,seed:42};mathRounds.set(id,config);payload={config};
      }else{
        const attempt=replayMathRound(mathRounds.get(body.id),body.answers,20);assert(attempt,'Server replay matches client answers');
        const verified={...attempt,verified:true,xp:attempt.correct*10};mathEntries.unshift(verified);payload={attempt:verified};
      }
    }
    else if(key==='is_content_admin')payload=adminFixture;
    else if(key==='editorial_overview'){assert(adminFixture);payload={drafts:12,published:82,questions:60,settings:{enabled:true,run_time:'05:30:00',counts:{en:6,hi:6,gk:6,current:6},auto_language:true},coverage:[{kind:'en',topic:'Grammar',total:30},{kind:'hi',topic:'Writing',total:20},{kind:'gk',topic:'Science',total:10}],runs:[{id:'fixture-run',scope:'scheduled',status:'completed',count:8,started_at:today+'T01:00:00Z'}]};}
    else if(key==='admin_study_health'){assert(adminFixture);payload={students:adminStudents,active:40,study_days:250,study_hours:48.5,quiz_editions:30,word_editions:30,knowledge_editions:29,today:{quiz:10,words:10,knowledge:3},tomorrow:{quiz:4,words:0,knowledge:0}};}
    else if(key==='admin_online_learners'){assert(adminFixture);payload=onlineLearners;}
    else if(key==='admin_backend_health'){assert(adminFixture);payload={sampled_at:new Date().toISOString(),connection_count:8,connection_limit:60,active_queries:1,slow_queries:0,practice_mean_ms:45,practice_calls:20,warnings:[]};}
    else if(key==='app_presence_heartbeat'){assert(!adminFixture);payload=null;}
    else if(key==='editorial_list'){assert(adminFixture);const args=req.postDataJSON();payload={total:1,entries:[{id:'draft-fixture',type:args.entry_type,stage:'draft',data:args.entry_type==='article'?{title:'Sample article',kind:'GK',paragraphs:[]}: {prompt:'Sample draft question',kind:'en',level:'Beginner',mode:'both',options:['A','B','C','D'],answer:0},origin:'manual',revision:1,changed_at:today+'T00:00:00Z'}]};}
    else if(key==='admin_users'){assert(adminFixture);payload={total:1,admins:1,users:[{id:user.id,email:user.email,created_at:today+'T00:00:00Z',last_sign_in_at:null,administrator:true,track:'en',goal:20,timezone:'Asia/Kolkata',quizzes:0}]};}
    else if(key==='admin_level_overview'){assert(adminFixture);payload={settings:{enabled:true,limited_enabled:false,owner_draft_release:true,generation_enabled:false},readyLevels:500,learners:1,attempts:2,passed:1,bank:[{language:'en',total:31000,selected:31000,reviewed:60},{language:'hi',total:31000,selected:31000,reviewed:60}],coverage:[{level:1,category:'Beginner',ready:true,en:40,hi:40,target:40}],jobs:[]};}
    else if(key==='admin_level_quality_report'){assert(adminFixture);payload={settings:{review_enabled:true,review_slots:100,master_slots:10,free_tier_confirmed:true},selected:62000,selectedReviewed:120,aiReviewed:0,flagged:0,reviewSlotsUsed:0,masterReady:0,masterLevels:0,masterSlotsUsed:0,ownerDraftRelease:true,latestBatch:null};}
    else if(key==='level_path_enabled')payload=levelSmoke;
    else if(key==='level_dashboard'){assert(levelSmoke);payload=levelDashboard();}
    else if(key==='level_overview'){assert(levelSmoke);payload=levelOverview;}
    else if(key==='level_study_time'){assert(levelSmoke);payload={secondsToday:120,passedDays:levelOverview.stats.passed?1:0};}
    else if(key==='level_study_ping'){assert(levelSmoke);payload=120;}
    else if(key==='study_progress_summary'){payload={knowledge:3,words:4,word_tests:1,daily:{count:2,average:80},weekly:{count:1,average:75}};}
    else if(key==='word_course_state')payload={completed:5};
    else if(key==='application_writing_progress')payload=[{language:'en',passed_levels:2},{language:'hi',passed_levels:1}];
    else if(key==='game_results'&&req.method()==='HEAD')return route.fulfill({status:200,headers:{...headers,'content-range':'0-0/7'},body:''});
    else if(key==='course_day_progress')payload=[{completed_days:2}];
    else if(key==='level_study_leaderboard'){assert(levelSmoke);payload={entries:[{position:1,name:'Fixture learner',overall:1,weekly:1,streak:1,mine:true}],my_rank:1};}
    else if(key==='level_weekly_scoreboard'){assert(levelSmoke);payload={week:'2026-12-14',entries:[{position:1,name:'Fixture learner',score:24,mine:true}],my_rank:1};}

    else if(key==='begin_level'){
      assert(levelSmoke&&(!levelOverview.attempt||levelOverview.attempt.finished));
      const seq=++levelSequence;
      const items=Array.from({length:10},(_,i)=>{
        const lang=displayLanguage==='both'?(i%2?'hi':'en'):displayLanguage;
        const sample=lang==='hi'?hindiItems[0]:englishItems[0];
        return {...sample,id:'level-'+seq+'-'+i,prompt:sample.prompt+' '+seq+':'+(i+1)};
      });
      levelOverview.attempt={id:'attempt-'+seq,language:displayLanguage,items,answers:{},score:null,passed:null,finished:false};
      payload=levelOverview;
    }
    else if(key==='answer_level'){
      assert(levelSmoke);const {attempt_id,question_id,response}=req.postDataJSON(),a=levelOverview.attempt;
      assert.equal(attempt_id,a.id);assert(!a.answers[question_id],'Duplicate answer RPC');
      const q=a.items.find(i=>i.id===question_id);assert(q&&q.options.includes(response.value));
      levelAnswers.push({language:q.language,value:response.value});
      payload={correct:response.value===q.options[0],solution:q.options[0],explanation:'Fixture feedback.',revision:'Try again.'};
      a.answers[question_id]=payload;levelOverview.stats.answered++;
    }
    else if(key==='submit_level'){
      assert(levelSmoke);const a=levelOverview.attempt;assert.equal(req.postDataJSON().attempt_id,a.id);
      assert.equal(Object.keys(a.answers).length,10);
      a.score=Object.values(a.answers).filter(f=>f.correct).length;
      a.passed=a.score>=8&&['en','hi'].every(l=>{const q=a.items.filter(i=>i.language===l);return !q.length||q.filter(i=>a.answers[i.id].correct).length/q.length>=.8;});
      a.finished=true;levelHistory.unshift({id:a.id,level:levelOverview.level,language:a.language,score:a.score,passed:a.passed,total:10,day:today,created_at:today+'T00:00:00Z'});
      if(a.passed){levelOverview.level++;levelOverview.categoryLevel++;levelOverview.nextLevel++;levelOverview.stats.passed++;levelOverview.attempt=null;}
      payload=levelOverview;
    }
    else if(key==='admin_practice_coverage'){assert(adminFixture);payload={cells:[{step:1,language:'en',total:100}],today:{done:1,generated:5,failed:0}};}
    else if(key==='admin_practice_questions'){assert(adminFixture);payload=[];}
    else if(key==='admin_smart_ai_state'){assert(adminFixture);payload={settings:{enabled:true,daily_budget:24,target:60},pools:[],today:{jobs:0,requested:0,accepted:0,failed:0},recent:[]};}
    else if(key==='admin_gemini_usage'){assert(adminFixture);payload=[];}
    else if(key==='learning_plans'){if(req.method()==='PATCH'){savedPlan={...savedPlan,...req.postDataJSON()};payload={user_id:user.id};}else payload=[savedPlan];}
    else if(key==='set_study_reminder')payload=null;
    else if(key==='profiles')payload=[{track:'en',goal:20,timezone:'Asia/Kolkata'}];
    else if(key==='reminders')payload=[{enabled:false,local_time:'19:30',weekdays:[0,1,2,3,4,5,6],timezone:'Asia/Kolkata'}];
    else if(key==='word_reviews')payload=[];
    else if(key==='vocabulary'){if(adminFixture&&req.method()==='HEAD')return route.fulfill({status:200,headers:{...headers,'content-range':'0-0/569'},body:''});payload=vocabulary;}
    else if(key==='practice_overview')payload=activeOverview;
    else if(key==='study_master_hub'){assert(completed);payload=masterHub();}
    else if(key==='issue_master_certificate'){assert(completed);certificate??={certificate_id:'00000000-0000-4000-8000-000000000001',learner_name:'UI Learner & मित्र',assigned_start:1,passed_steps:150,completed_on:today,issued_at:today+'T00:00:00Z'};payload=certificate;}
    else if(key==='begin_master_practice'){assert(completed);const {mode,tier}=req.postDataJSON(),k=mode==='revision'?mode+tier:mode;if(!masterSessions[k]||(mode==='revision'&&masterSessions[k].finished)){masterSessions[k]={id:'master-'+(++masterSeq),kind:mode,scope:mode==='challenge'?'2026-12-14':mode==='revision'?String(tier):today,level_end:tier,language:'en',items:[{id:'master-q',type:'mcq',language:'en',prompt:'Master sample question',options:['go','book','sun','table']}],answers:{},total:1,score:null,passed:null,finished:false};}payload=masterSessions[k];}
    else if(key==='answer_master_practice'){const {attempt_id,question_id}=req.postDataJSON(),a=Object.values(masterSessions).find(s=>s.id===attempt_id);assert(a);a.answers[question_id]??={correct:true,solution:'go',explanation:'Master server feedback.',revision:'Revise this topic.'};payload=a.answers[question_id];}
    else if(key==='finish_master_practice'){const a=Object.values(masterSessions).find(s=>s.id===req.postDataJSON().attempt_id);assert(a&&Object.keys(a.answers).length===a.total);a.finished=true;a.score=a.total;a.passed=true;payload=a;}
    else if(key==='begin_practice'){assert(activeOverview.pace.remaining_steps>0);activeOverview={...activeOverview,pace:{...activeOverview.pace,locked:true},attempt:{id:'test-practice-'+activeOverview.step,step:activeOverview.step,items:practiceItems,answers:{},score:null,passed:null,finished:false}};payload=activeOverview;}
    else if(key==='finish_practice'){assert.equal(Object.keys(activeOverview.attempt.answers).length,practiceItems.length);activeOverview={...activeOverview,step:activeOverview.step+1,last_advanced:today,learning_day:activeOverview.learning_day+1,completed_days:activeOverview.completed_days+1,attempt:{...activeOverview.attempt,score:practiceItems.length,passed:true,finished:true},pace:{...activeOverview.pace,passed_today:activeOverview.pace.passed_today+1,remaining_steps:activeOverview.pace.remaining_steps-1}};payload=activeOverview;}
    else if(key==='answer_practice'){const args=req.postDataJSON();await pause(args.question_id==='perf-a'?2600:100);const question=activeOverview.attempt.items.find(i=>i.id===args.question_id);assert(question);payload={correct:args.response.value===question.options[0],solution:question.options[0],explanation:'Server graded answer.',revision:'Practise again.'};activeOverview.attempt.answers[args.question_id]=payload;}
    else if(key==='get_current_affairs')payload={day:today,status:'ready',questions:newsQuestions.map(q=>newsAnswers[q.id]??q),timing:{startedAt:new Date().toISOString(),finishedAt:null}};
    else if(key==='answer_current_affair_delta'){const args=req.postDataJSON(),q=newsQuestions[args.question_id-1];newsAnswers[q.id]??={...q,answer:0,selected:args.selected_option,explanationEn:'Server graded news.',explanationHi:'Server graded news.'};payload={day:today,question:newsAnswers[q.id],answered_count:Object.keys(newsAnswers).length,timing:{startedAt:new Date().toISOString(),finishedAt:Object.keys(newsAnswers).length===10?new Date().toISOString():null}};}
    else if(key==='practice_history')payload=[{day:today,step:1,score:18,total:20,passed:true,attempt:1}];
    else if(key==='study_daily_missions')payload={day:today,quiz_done:true,quiz_ready:true,news_ready:true,news_answered:4};
    else if(key==='study_revision_items')payload=[{key:'a'.repeat(32),source:'quiz',day:'2026-12-15',prompt:'Choose the verb',language:'en',options:['go','book','sun','table'],solution:'go',explanation:'Go is a verb.',tip:'',reviewed}];
    else if(key==='study_mark_revision'){reviewed=req.postDataJSON().reviewed;payload=null;}
    else if(key==='study_achievement_counts')payload={practice:1,perfect_quiz:1,news:0,words:2,writing:0,revision:reviewed?1:0};
    else if(key==='study_quiz_history')payload=[];
    else if(key==='get_challenge_leaderboard_page'){
      const args=req.postDataJSON();const entries=[...top(args.challenge),myEntry];
      payload={day:today,opted:true,top:entries.slice(0,3),entries:args.page_size?entries.slice(args.page_offset,args.page_offset+args.page_size):[],total_count:4,my_entry:myEntry,my_row:4};
    }else if(key==='study_leaderboard')payload={entries:[],my_rank:null};
    else return route.fulfill({status:400,headers,body:JSON.stringify({message:'Unexpected fixture endpoint: '+key})});
    return route.fulfill({status:200,headers,body:JSON.stringify(payload)});
  });
  return {context,requested,levelAnswers,levelHistory,emitSignal,adminUpdate:()=>{adminStudents++;onlineLearners++;emitSignal('admin',null,'content');},advanceOtherDevice:()=>{activeOverview={...activeOverview,step:activeOverview.step+1,learning_day:activeOverview.learning_day+1,pace:{...activeOverview.pace,passed_today:1,remaining_steps:1}};emitSignal('learner',user.id);}};
}
try{
  for(let i=0;i<50;i++){try{if((await fetch(base)).ok)break;}catch{}await pause(200);}
  browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
  if(levelSmoke){
    for(const [width,height,language] of [[390,844,'hi'],[1440,900,'both'],[390,844,'en']]){
      const {context,requested,levelAnswers,levelHistory}=await fixtureContext(width,height,false,language);
      const page=await context.newPage(),errors=[];
      let stage='opening dashboard';
      page.on('pageerror',e=>errors.push(e.message));
      page.on('crash',()=>console.error('Page crash',engine,language,stage));
      page.on('close',()=>{if(stage!=='complete')console.error('Unexpected page close',engine,language,stage);});
      await page.goto(base);
      const hi=language==='hi';
      const btn=(en,hindi)=>page.getByRole('button',{name:hi?hindi:en,exact:true});
      await waitVisible(page.locator('.learning-dashboard .goal-card'));
      // The fixture blocks service workers. Simulate the active worker's reply.
      await page.evaluate(() => {
        const workers = navigator.serviceWorker;
        workers.dispatchEvent(new MessageEvent('message', {
          source: workers.controller, data: {type:'APP_ENTRY_STATUS', current:false}
        }));
      });
      const notice = page.locator('.app-update');
      await waitVisible(notice);
      await waitVisible(notice.getByRole('button',{name:hi?'अपडेट करें':'Update app',exact:true}));
      for (const w of width < 800 ? [320, width] : [width]) {
        await page.setViewportSize({width:w,height});
        assert(await notice.evaluate(card => {
          const rect = card.getBoundingClientRect();
          return rect.left >= 10 && rect.right <= innerWidth - 10 &&
            [card,...card.querySelectorAll('button')].every(el =>
              el.scrollWidth <= el.clientWidth && el.offsetHeight >= 44);
        }), 'Update notice must fit at '+w+'px in '+language);
      }
      await notice.getByRole('button',{name:hi?'बाद में':'Later',exact:true}).click();
      await notice.waitFor({state:'detached'});
      const goal = page.locator('.learning-dashboard .orbit');
      await waitVisible(goal.getByRole('heading',{name:hi?'एक स्तर पास करें':'Pass one level',exact:true}));
      await waitVisible(goal.locator('.orbit-fox'));
      assert.equal(await goal.getByRole('progressbar').getAttribute('aria-valuemax'),'10');
      assert.equal(await goal.getByRole('progressbar').getAttribute('aria-valuenow'),'0');
      assert.equal(await goal.getByText(/minutes|min plan|मिनट|goal days/i).count(),0);
      await waitVisible(page.getByRole('progressbar',{name:hi?'पाठ्यक्रम की प्रगति':'Curriculum progress'}));
      await waitVisible(page.locator('.mission-board'));
      if(language==='both')await waitVisible(page.locator('.dashboard-word'));
      else{
        const spotlight=page.locator('[aria-labelledby="level-word-spotlight"]');
        await waitVisible(spotlight);
        assert.equal(await spotlight.locator('p').getAttribute('lang'),language);
        const shown=await spotlight.locator('p').textContent();
        assert(vocabulary.some(w=>w[language]===shown),'Spotlight uses selected language without altering original words');
      }
      await fit(page,'Level home '+language);
      const installButton = btn('Install app','ऐप इंस्टॉल करें');
      await waitVisible(installButton);
      assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'),'noindex,nofollow');
      await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
      await installButton.waitFor({state:'hidden'});
      await page.locator('.auth-install-dialog button').click();
      await page.locator('.auth-install-dialog').waitFor({state:'hidden'});
      assert(requested.includes('level_path_enabled')&&requested.includes('level_dashboard'));
      await btn('Start practice','अभ्यास शुरू करें').click();
      if(language!=='hi')await waitVisible(page.getByRole('heading',{name:'English fixture lesson'}));
      if(language!=='en')await waitVisible(page.getByRole('heading',{name:'हिन्दी अभ्यास पाठ'}));
      if(language==='hi')assert.equal(await page.getByRole('heading',{name:'English fixture lesson'}).count(),0);
      if(language==='en')assert.equal(await page.getByRole('heading',{name:'हिन्दी अभ्यास पाठ'}).count(),0);
      const answerAttempt=async(wrong)=>{
        for(let i=0;i<10;i++){
          const attempt=levelHistory.length+1;
          stage='attempt '+attempt+' question '+(i+1);
          // Every question reuses the same heading ID. Wait for this particular
          // prompt before interacting, even when the next render is delayed.
          const expectedLang=language==='both'?(i%2?'hi':'en'):language;
          const prompt=(expectedLang==='hi'?'सही शब्द चुनें — मूल प्रश्न':'Choose the verb for this practice')+' '+attempt+':'+(i+1);
          const question=page.locator('#practice-question').and(page.getByRole('heading',{name:prompt,exact:true}));
          await waitVisible(question);
          assert.equal(await question.getAttribute('lang'),expectedLang);
          const options=page.locator('.practice-option');
          assert.equal(await options.count(),4);
          await options.nth(wrong?1:0).click();
          const check=btn('Check answer','उत्तर जाँचें');
          await check.click();
          const next=btn(i===9?'Finish questions':'Next question',i===9?'प्रश्न समाप्त करें':'अगला प्रश्न');
          await waitVisible(next);
          assert.equal(levelAnswers.length,(attempt-1)*10+i+1,'One server confirmation per question');
          assert.equal(levelAnswers.at(-1).language,expectedLang);
          await fit(page,'Level question '+language);
          await next.click();
        }
        await btn('Submit level','स्तर जमा करें').click();
      };
      await btn('Start level','स्तर शुरू करें').click();
      if(hi){
        await answerAttempt(true);
        await waitVisible(btn('Retry level','स्तर दोबारा करें'));
        assert.equal(levelHistory[0].passed,false);
        await btn('Retry level','स्तर दोबारा करें').click();
      }
      await answerAttempt(false);
      await waitVisible(page.getByRole('heading',{name:hi?/स्तर 1.*!/:/Level 1.*Passed!/}));
      assert.equal(levelHistory[0].passed,true);
      assert.equal(requested.filter(k=>k==='answer_level').length,hi?20:10);
      assert.equal(new Set(levelAnswers.map(a=>a.language)).size,language==='both'?2:1);
      await fit(page,'Level result '+language);
      await btn('Continue','जारी रखें').click();
      await waitVisible(btn('Start level','स्तर शुरू करें'));
      await page.locator(width<800?'.mobile-nav':'.desktop-nav').getByRole('button',{name:hi?'होम':'Home',exact:true}).click();
      await waitVisible(goal.getByRole('heading',{name:hi?'आज का लक्ष्य पूरा!':'Goal complete!',exact:true}));
      assert.equal(await installButton.count(),0);
      await waitVisible(goal.getByText(hi?'स्तर 2':'Level 2',{exact:true}));
      assert(!requested.includes('level_study_ping') && !requested.includes('level_study_time'));
      await page.locator('.workspace').getByRole('button',{name:hi?'प्रगति देखें':'View progress',exact:true}).click();
      await waitVisible(page.getByRole('heading',{name:hi?'हाल का अभ्यास':'Recent practice'}));
      await waitVisible(page.locator('.progress-recent-list > div').filter({hasText:'10/10'}));
      await waitVisible(page.getByRole('progressbar',{name:hi?'पाठ्यक्रम की प्रगति':'Curriculum progress'}));
      await waitVisible(page.locator('.progress-module').filter({hasText:'5/520'}));
      assert.equal(await page.locator('.progress-level').count(),5);
      assert.equal(await page.locator('.progress-calendar-day').count(),28);
      assert(requested.includes('study_progress_summary'));
      await fit(page,'Restored level progress '+language);
      await page.locator(width<800?'.mobile-nav':'.desktop-nav').getByRole('button',{name:hi?'होम':'Home',exact:true}).click();
      await page.locator('.learning-shortcut').filter({hasText:hi?'अध्ययन रैंकिंग':'Study leaderboard'}).click();
      await waitVisible(page.locator('.leaderboard-winner').filter({hasText:'Fixture learner'}));
      await btn('Weekly test scores','साप्ताहिक परीक्षा के अंक').click();
      await waitVisible(page.getByText(/Fixture learner.*24\/30/));
      await fit(page,'Level rankings '+language);
      assert.deepEqual(errors,[]);
      stage='complete';
      await context.close();
      console.log('PASS '+engine+' unified level path '+language+': actual release flag, goal, language, answers, '+(hi?'failure/retry, ':'')+'pass and unlock');
    }
  }else{
  // Admin read-only navigation with mocked APIs. No production user data or writes.
  for(const [width,height] of (engine==='webkit'?[[390,844]]:[[1440,900],[390,844],[320,720]])){
    const {context,requested,adminUpdate}=await fixtureContext(width,height,false,'both',false,'ready',false,true);
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base);
    await waitVisible(page.getByRole('heading',{name:'Admin overview',exact:true}));
    await waitVisible(page.locator('.console-kpi').filter({hasText:'Enrolled learners'}).getByText('100',{exact:true}));
    await waitVisible(page.locator('.console-kpi-online').getByText('3',{exact:true}));
    await waitVisible(page.locator('.live-connected'));
    await waitVisible(page.locator('.console-resources').getByText('569',{exact:true}));
    assert.equal(await page.locator('.console-kpi').count(),5);
    assert.equal(await page.locator('.console-bar').count(),3);
    assert.equal(await page.locator('.console-edition').count(),2);
    await fit(page,'Admin overview '+width);
    assert.equal(requested.filter(k=>k==='admin_study_health').length,1);
    await page.getByRole('button',{name:'Refresh data',exact:true}).click();
    await waitVisible(page.getByRole('button',{name:'Refresh data',exact:true}));
    assert.equal(requested.filter(k=>k==='admin_study_health').length,2);
    await page.evaluate(()=>{window.__livePageMarker='same document';});
    adminUpdate();
    await waitVisible(page.locator('.console-kpi').filter({hasText:'Enrolled learners'}).getByText('101',{exact:true}));
    // Online counts are intentionally polled rather than reset by every learner signal.
    await waitVisible(page.locator('.console-kpi-online').getByText('3',{exact:true}));
    await waitVisible(page.getByRole('heading',{name:'Backend health'}));
    assert.equal(await page.evaluate(()=>window.__livePageMarker),'same document','Admin updates without navigation');
    const listRequest=page.waitForRequest(r=>new URL(r.url()).pathname.endsWith('/editorial_list'));
    await page.getByRole('button',{name:'Review quiz drafts'}).click();
    assert.equal((await listRequest).postDataJSON().stage_filter,'draft');
    await waitVisible(page.getByRole('button',{name:'Sample draft question'}));
    await fit(page,'Admin draft filter '+width);
    const nav=page.getByRole('navigation',{name:'Content Studio navigation'});
    await nav.getByRole('button',{name:'Users & admins',exact:true}).click();
    await waitVisible(page.getByText(user.email,{exact:true}));await fit(page,'Admin users '+width);
    await nav.getByRole('button',{name:'Practice bank',exact:true}).click();
    await waitVisible(page.getByRole('heading',{name:'500-level practice bank'}));await waitVisible(page.getByText('Master Plus generation is blocked during owner-draft release.'));await fit(page,'Admin practice '+width);
    await nav.getByRole('button',{name:'GK & skills',exact:true}).click();
    await waitVisible(page.getByRole('button',{name:'Sample article'}));
    await nav.getByRole('button',{name:'Automation',exact:true}).click();
    await waitVisible(page.getByRole('heading',{name:'Smart AI Engine V2'}));await fit(page,'Admin automation '+width);
    await nav.getByRole('button',{name:'Overview',exact:true}).click();
    await waitVisible(page.getByRole('heading',{name:'Admin overview',exact:true}));
    assert.deepEqual(errors,[]);
    assert(!requested.some(k=>k==='editorial_save'||k==='editorial_publish_batch'||k==='admin_smart_ai_settings'));
    console.log('PASS '+engine+' admin console '+width+'px: metrics, refresh, all modules and draft filter');
    await context.close();
  }
  // Hold preferences until practice has started, then hold the next
  // overview to prove that Home is visible before refresh completes.
  {
    const {context,advanceOtherDevice}=await fixtureContext(390,844);
    const page=await context.newPage();
    await page.clock.setFixedTime(new Date(today+'T08:00:00Z'));
    let releasePreferences, releaseProgress;
    const preferences=new Promise(resolve=>{releasePreferences=resolve;});
    const progress=new Promise(resolve=>{releaseProgress=resolve;});
    try {
      await page.route('**/rest/v1/reminders*',async route=>{
        if(route.request().method()==='GET')await preferences;
        await route.fallback();
      });
      const nextOverview=()=>page.waitForRequest(r=>r.method()==='POST' &&
        new URL(r.url()).pathname.endsWith('/practice_overview'),{timeout:10000});
      await Promise.all([nextOverview(),page.goto(base)]);
      releasePreferences();
      const goal=page.locator('.goal-card');
      await waitVisible(goal.getByText('0/2 steps passed today',{exact:true}));
      advanceOtherDevice();
      await page.route('**/rest/v1/rpc/practice_overview*',async route=>{
        if(route.request().method()==='POST')await progress;
        await route.fallback();
      });
      await Promise.all([nextOverview(),page.reload()]);
      await waitVisible(goal.getByText('0/2 steps passed today',{exact:true}));
      releaseProgress();
      await waitVisible(goal.getByText('1/2 steps passed today',{exact:true}));
      console.log('PASS '+engine+' Home overlaps preferences and refreshes the preview');
    } finally {
      releasePreferences();
      releaseProgress();
      await context.close();
    }
  }
  // Another device completes a step; the open Home view updates in place.
  {
    const {context,requested,advanceOtherDevice,emitSignal}=await fixtureContext(390,844);
    const page=await context.newPage();await page.goto(base);
    await waitVisible(page.locator('.goal-card').getByText('0/2 steps passed today',{exact:true}));
    await waitVisible(page.locator('.live-connected'));
    const baseline=requested.filter(k=>k==='practice_overview').length;
    emitSignal('learner','00000000-0000-4000-8000-000000000007');
    await pause(1900);assert.equal(requested.filter(k=>k==='practice_overview').length,baseline,'Other learner signals are ignored');
    await page.evaluate(()=>{window.__livePageMarker='same document';});
    advanceOtherDevice();
    await waitVisible(page.locator('.goal-card').getByText('1/2 steps passed today',{exact:true}));
    assert.equal(await page.evaluate(()=>window.__livePageMarker),'same document');
    assert(requested.includes('app_presence_heartbeat'),'Enrolled learner presence heartbeat');
    await fit(page,'Live learner dashboard');
    console.log('PASS '+engine+' realtime learner dashboard updates without reload');
    await context.close();
  }
  // Model an on-screen keyboard by contracting the viewport while an actual
  // setup field is focused. Physical keyboard/OS behavior is not emulated.
  {
    const {context}=await fixtureContext(390,844);
    const page=await context.newPage();
    await page.goto(base+'/#setup');
    const name=page.getByRole('textbox',{name:'Name',exact:true});
    await waitVisible(name);
    const dock=page.getByRole('navigation',{name:'Mobile navigation'});
    await name.tap();
    assert(await name.evaluate(e=>parseFloat(getComputedStyle(e).fontSize))>=16);
    await waitVisible(dock);
    await page.setViewportSize({width:390,height:500});
    await dock.waitFor({state:'hidden'});
    assert.equal(await page.locator('.shell').getAttribute('data-keyboard-open'),'true');
    await name.blur();
    await page.setViewportSize({width:390,height:844});
    await waitVisible(dock);
    await fit(page,'Setup after keyboard dismissal');
    console.log('PASS '+engine+' mobile keyboard viewport: dock yields while editing and returns after dismissal');
    await context.close();
  }

  // Existing app launched from its home screen: no install action or new success popup.
  {
    const {context}=await fixtureContext(390,844,false,'both',false,'ready',true);
    await context.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true,configurable:true}));
    const page=await context.newPage();
    await page.goto(base);await waitVisible(page.getByRole('heading',{name:'Sign in to begin'}));
    assert.equal(await page.getByRole('button',{name:'Install Brahmastra',exact:true}).count(),0);
    assert.equal(await page.locator('.auth-install-dialog').isVisible(),false);
    await context.close();
  }

  // Login redesign: exercise real form controls against mocked auth, never send email.
  for(const [width,height] of (engine==='webkit'?[[390,844],[320,720]]:[[1280,900],[390,844],[320,720]])){
    const {context,requested}=await fixtureContext(width,height,false,'both',false,'ready',true);
    const page=await context.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
    await page.goto(base);await waitVisible(page.getByRole('heading',{name:'Sign in to begin'}));
    assert.equal(await page.locator('.login-adventure-art').count(),1);
    assert.equal(await page.locator('.login-book-friend').evaluate(e=>getComputedStyle(e).animationName),'none');
    await page.emulateMedia({reducedMotion:'no-preference'});
    assert.equal(await page.locator('.login-book-friend').evaluate(e=>getComputedStyle(e).animationName),'auth-float');
    await page.emulateMedia({reducedMotion:'reduce'});
    await fit(page,'Login '+width);
    // Native prompts are emulated: this verifies our handling, not OS installation.
    const install=page.getByRole('button',{name:'Install Brahmastra',exact:true});
    const installDialog=page.locator('.auth-install-dialog');
    assert((await install.boundingBox()).height>=44,'Accessible install control');
    await install.click();
    await waitVisible(installDialog);
    assert.match(await installDialog.innerText(),/Add to Home [Ss]creen/);
    await fit(page,'Install help '+width);
    await installDialog.getByRole('button',{name:'Got it'}).click();
    await installDialog.waitFor({state:'hidden'});
    async function offerInstall(outcome){
      assert(await page.evaluate(outcome=>{
        const event=new Event('beforeinstallprompt',{cancelable:true});
        Object.assign(event,{prompt:()=>Promise.resolve(),userChoice:Promise.resolve({outcome})});
        window.dispatchEvent(event);
        return event.defaultPrevented;
      },outcome));
    }
    await offerInstall('dismissed');
    await install.click();
    await waitVisible(install);
    assert.equal(await installDialog.isVisible(),false,'Cancellation must not show success');
    await offerInstall('accepted');
    await install.click();
    await waitVisible(page.getByText('Installation requested. Check your home screen or app launcher.'));
    assert.equal(await installDialog.isVisible(),false,'Acceptance is not installation confirmation');
    await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
    await waitVisible(page.getByRole('heading',{name:'Brahmastra installed successfully!'}));
    assert.equal(await install.count(),0,'Installed button is removed');
    await fit(page,'Installation confirmed '+width);
    await installDialog.getByRole('button',{name:'OK',exact:true}).click();
    await installDialog.waitFor({state:'hidden'});
    await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
    assert.equal(await installDialog.isVisible(),false,'Duplicate success events must not reopen confirmation');
    const email=page.getByRole('textbox',{name:'Email',exact:true});
    const submit=page.getByRole('button',{name:'Send sign-in email'});
    assert.equal(await email.getAttribute('autocomplete'),'email');
    assert((await submit.boundingBox()).height>=44,'Accessible sign-in control');
    if(width<800){
      const viewport=await page.locator('meta[name="viewport"]').getAttribute('content');
      assert(!/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\D|$)/i.test(viewport),'Accessible page zoom retained');
      assert(await email.evaluate(e=>parseFloat(getComputedStyle(e).fontSize))>=16,'Prevent iOS input focus zoom');
      await email.tap();
      assert(Math.abs(await page.evaluate(()=>visualViewport.scale)-1)<.05,'Login input focus retains viewport scale');
    }
    await email.fill(user.email);
    await submit.click();
    const code=page.getByRole('textbox',{name:'Verification code'});
    await waitVisible(code);
    assert.equal(await code.getAttribute('autocomplete'),'one-time-code');
    await code.fill('000000');await page.getByRole('button',{name:'Verify',exact:true}).click();
    await waitVisible(page.getByRole('alert'));await fit(page,'Login error '+width);
    await code.fill('123456');await page.getByRole('button',{name:'Verify',exact:true}).click();
    await waitVisible(page.getByRole('heading',{name:'Today’s missions'}));
    assert.equal(requested.filter(k=>k==='otp').length,1);
    assert.equal(requested.filter(k=>k==='verify').length,2);
    assert.deepEqual(errors,[],'Login browser errors');
    console.log('PASS '+engine+' login '+width+'px: artwork, reduced motion, email/OTP, error and sign-in');
    await context.close();
  }
  for(const [width,height] of (engine==='webkit'?[[390,844]]:[[1280,900],[390,844],[320,720]])){

    const {context,requested}=await fixtureContext(width,height);
    const page=await context.newPage();
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    await page.goto(base);
    await waitVisible(page.getByRole('heading',{name:'Today’s missions'}));
    await waitVisible(page.getByText('1/3 missions complete'));
    await waitVisible(page.getByText('0/2 steps passed today',{exact:true}));
    const goal=page.locator('.goal-card');
    assert.equal(await goal.getAttribute('data-goal-state'),'active');
    assert.equal(await goal.locator('progress').getAttribute('value'),'0');
    assert.equal(await goal.locator('progress').getAttribute('max'),'2');
    assert.equal(await goal.locator('.goal-rocket').count(),1);
    assert.equal(await goal.locator('.goal-character').evaluate(e=>getComputedStyle(e).animationName),'none','Respect reduced motion');
    const goalBounds=await goal.boundingBox();assert(goalBounds&&goalBounds.height<=260,'Compact goal card at '+width+'px: '+JSON.stringify(goalBounds));
    await page.emulateMedia({reducedMotion:'no-preference'});
    assert.equal(await goal.locator('.goal-character').evaluate(e=>getComputedStyle(e).animationName),'goal-float');
    await page.emulateMedia({reducedMotion:'reduce'});
    await waitVisible(page.getByText('4/10 answered'));
    await fit(page,'Dashboard '+width);
    await page.locator('.word-mini-options button').first().click();
    await waitVisible(page.locator('.word-mini-feedback'));
    assert(!requested.includes('get_daily_quiz')&&!requested.includes('get_current_affairs'),'Home must not start a ranked timer');
    if(width<800){
      await waitVisible(page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('button',{name:'Practice',exact:true}));
      const dock=page.getByRole('navigation',{name:'Mobile navigation'});
      assert.equal(await dock.getByRole('button').count(),5,'Four primary tabs plus More');
      assert.equal(await dock.locator('svg.cartoon-nav-art').count(),5,'Every tab has a custom cartoon');
      assert.equal(await dock.getByRole('button',{name:'Home',exact:true}).getAttribute('aria-current'),'page');
      const bounds=await dock.boundingBox();
      assert(bounds&&bounds.x>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=height+1,'Dock remains in mobile viewport');
      for(const button of await dock.getByRole('button').all()){
        const box=await button.boundingBox();assert(box&&box.width>=44&&box.height>=44,'Accessible mobile touch target');
      }
      const compactDock=await page.locator('.shell .sidebar').boundingBox();
      const maxDockHeight=width<=360?65:71;
      assert(compactDock&&compactDock.height<=maxDockHeight,'Compact dock height '+JSON.stringify(compactDock));
      for(const stage of await dock.locator('.cartoon-nav-stage').all()){
        const dimensions=await stage.evaluate(e=>({width:parseFloat(getComputedStyle(e).width),height:parseFloat(getComputedStyle(e).height)}));
        assert(dimensions.width<=36&&dimensions.height<=36,'Compact cartoon icon '+JSON.stringify(dimensions));
      }
      const touch=await dock.getByRole('button',{name:'Home',exact:true}).evaluate(e=>getComputedStyle(e).touchAction);
      assert(['pan-x pan-y','pan-y pan-x','manipulation'].includes(touch),'Dock suppresses accidental double-tap zoom: '+touch);
      assert.equal(await page.locator('body').evaluate(e=>getComputedStyle(e).touchAction),'manipulation','Content keeps pinch zoom enabled');
      await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
      const scrolled=await dock.boundingBox();
      assert(scrolled&&Math.abs(scrolled.y-bounds.y)<2,'Dock stays fixed while content scrolls');
      assert(await page.evaluate(()=>scrollY)>0,'Learner page can scroll vertically');
      await dock.getByRole('button',{name:'Home',exact:true}).tap();
      assert(await page.evaluate(()=>scrollY)<2,'Tab selection returns to top');
      const padding=await page.locator('.workspace .container').evaluate(e=>parseFloat(getComputedStyle(e).paddingBottom));
      assert(padding>=bounds.height,'Bottom content has room for the floating dock');
      assert.equal(await dock.locator('.cartoon-character').first().evaluate(e=>getComputedStyle(e).animationName),'none','Reduced-motion preference respected');
      const themeResults=await page.evaluate(()=>{
        const shell=document.querySelector('.shell'),sidebar=shell.querySelector('.sidebar'),active=sidebar.querySelector('.cartoon-tab.active');
        const original=shell.getAttribute('data-theme');
        try{return ['violet','ocean','sunset','forest'].map(theme=>{
          shell.setAttribute('data-theme',theme);
          return {theme,glass:getComputedStyle(sidebar,'::before').backgroundColor,active:getComputedStyle(active).backgroundColor,label:getComputedStyle(active).color};
        });}finally{if(original===null)shell.removeAttribute('data-theme');else shell.setAttribute('data-theme',original);}
      });
      assert.equal(new Set(themeResults.map(t=>t.glass)).size,4,'Each Setup theme gives a different glass color');
      assert.equal(new Set(themeResults.map(t=>t.active)).size,4,'Active button follows Setup theme');
      assert.equal(new Set(themeResults.map(t=>t.label)).size,4,'Active label follows Setup theme');
      for(const t of themeResults)assert.match(t.glass,/^rgba\(\d+, \d+, \d+, 0\.82\)$/,'Glass is translucent, not solid black');
      const getGlass=()=>page.locator('.shell .sidebar').evaluate(e=>getComputedStyle(e,'::before').backgroundColor);
      const lightGlass=await getGlass();
      await page.emulateMedia({colorScheme:'dark'});
      assert.equal(await getGlass(),lightGlass,'Phone dark mode cannot override Setup theme');
      await page.emulateMedia({colorScheme:'light'});

      await page.getByRole('button',{name:'More sections'}).click();
      await waitVisible(page.getByRole('group',{name:'More sections'}).getByRole('button',{name:'Offline & Downloads'}));
      await page.keyboard.press('Escape');
      await page.getByRole('group',{name:'More sections'}).waitFor({state:'hidden'});
      assert(await dock.getByRole('button',{name:'More sections'}).evaluate(e=>e===document.activeElement),'Escape restores focus to More');
    }
    await page.locator('.mission-card').filter({hasText:'Daily Quiz'}).click();
    await waitVisible(page.getByText('Quiz Champion',{exact:true}));
    await waitVisible(page.getByText('Your rank',{exact:true}));
    await page.getByRole('button',{name:'View More Rankings'}).click();
    await waitVisible(page.locator('.challenge-rows .mine'));
    assert.equal(await page.locator('.challenge-rows .mine').count(),1);
    await fit(page,'Quiz board '+width);
    await page.goto(base+'/#current-affairs');
    await waitVisible(page.getByText('News Champion',{exact:true}));
    await fit(page,'News board '+width);
    assert(!requested.includes('get_daily_quiz')&&!requested.includes('get_current_affairs'),'Leaderboard viewing must not start a timer');
    const boardsBefore=requested.filter(k=>k==='get_challenge_leaderboard_page').length;
    await page.getByRole('button',{name:'English',exact:true}).click();
    await page.getByRole('button',{name:'Start / resume'}).click();
    await waitVisible(page.getByRole('heading',{name:'Sample news 1'}));
    await page.locator('.current-options button').first().click();
    await waitVisible(page.getByText('Server graded news.',{exact:true}));
    assert.equal(requested.filter(k=>k==='get_challenge_leaderboard_page').length,boardsBefore,'Incomplete news answer never reranks entire board');
    assert.equal(requested.filter(k=>k==='get_current_affairs').length,1,'News answer uses delta rather than reloading entire edition');
    await page.goto(base+'/#practice');
    await waitVisible(page.getByRole('button',{name:'Start questions'}));
    await page.getByRole('button',{name:'Start questions'}).click();
    await waitVisible(page.getByRole('heading',{name:'Choose the verb for this practice'}));
    const overviewBefore=requested.filter(k=>k==='practice_overview').length;
    const historyBefore=requested.filter(k=>k==='practice_history').length;
    await page.locator('label.practice-option').filter({hasText:'go'}).click();
    assert.equal(await page.getByRole('radio',{name:/go/}).isChecked(),true);
    const answersBefore=requested.filter(k=>k==='answer_practice').length;
    // Simulate a slower connection and a double submit in the same event loop.
    await page.getByRole('button',{name:'Check answer'}).evaluate(button=>{
      const form=button.closest('form');
      form.requestSubmit(button);form.requestSubmit(button);
    });
    await waitVisible(page.getByRole('button',{name:'Checking…'}));
    assert.equal(await page.getByRole('button',{name:'Checking…'}).isDisabled(),true,'Pending submit disables button');
    assert.equal(await page.locator('.practice-check-spinner').count(),1,'Immediate pending indicator');
    assert.equal(await page.getByText('Server graded answer.',{exact:true}).count(),0,'No invented result before server response');
    await waitVisible(page.getByText('Waiting for confirmation.',{exact:false}));
    await waitVisible(page.getByText('Server graded answer.',{exact:true}));
    assert.equal(requested.filter(k=>k==='answer_practice').length,answersBefore+1,'Double submit sends exactly one grading request');
    await page.waitForFunction(()=>performance.getEntriesByName('brahmastra:practice:feedback').length===1);
    const measures=await page.evaluate(()=>['rpc','feedback'].map(name=>performance.getEntriesByName('brahmastra:practice:'+name)[0]?.duration));
    assert(measures[0]>=900&&measures[1]>=measures[0],'Local timings include actual server wait and feedback rendering');
    assert.equal(await page.locator('.practice-check-spinner').count(),0,'Confirmed feedback removes pending indicator');
    assert.equal(requested.filter(k=>k==='practice_overview').length,overviewBefore,'Answer must not reload practice overview');
    assert.equal(requested.filter(k=>k==='practice_history').length,historyBefore,'Answer must not reload history');
    await page.getByRole('button',{name:'Next question'}).click();
    await waitVisible(page.getByRole('heading',{name:'Choose another verb'}));
    await page.locator('label.practice-option').filter({hasText:'run'}).click();
    await page.getByRole('button',{name:'Check answer'}).click();
    await waitVisible(page.getByText('Server graded answer.',{exact:true}));
    await page.getByRole('button',{name:'Finish questions'}).click();
    await page.getByRole('button',{name:'Submit practice'}).click();
    await waitVisible(page.getByRole('heading',{name:'Step passed'}));
    await waitVisible(page.getByText('1/2 steps passed today · 1 remaining',{exact:true}));
    await page.getByRole('button',{name:'Next step',exact:true}).click();
    await waitVisible(page.getByRole('heading',{name:'Choose the verb for this practice'}));
    assert.equal(requested.filter(k=>k==='begin_practice').length,2,'Next step available within same day');
    await page.goto(base+'/#revision');
    await waitVisible(page.getByRole('heading',{name:'Mistake Revision Center'}));
    await waitVisible(page.getByText('Choose the verb',{exact:true}));
    await page.getByRole('button',{name:/Choose the verb/}).click();
    await page.getByRole('button',{name:'book',exact:true}).click();
    await waitVisible(page.getByText('Go is a verb.',{exact:true}));
    await page.getByRole('button',{name:'Mark reviewed',exact:true}).click();
    await waitVisible(page.getByText('You’re all caught up!'));
    await fit(page,'Revision '+width);
    await page.goto(base+'/#achievements');
    await waitVisible(page.getByText('2 / 8 badges earned'));
    assert.equal(await page.locator('.achievement.earned').count(),2);
    await fit(page,'Achievements '+width);
    assert.equal(await page.getByText('Brave voice',{exact:true}).count(),0,'Retired badge is absent');
    assert.equal(await page.locator('.achievement').count(),8);
    const vocabRequests=requested.filter(k=>k==='vocabulary').length;
    assert(vocabRequests>=1,'First visit loaded vocabulary');
    await page.reload();
    await waitVisible(page.getByRole('heading',{name:'Achievement collection'}));
    assert.equal(requested.filter(k=>k==='vocabulary').length,vocabRequests,'Public vocabulary cached across reload');
    await page.goto(base+'/#speaking');
    await waitVisible(page.getByRole('heading',{name:'Today’s missions'}));
    assert.equal(await page.getByText('Speaking Academy',{exact:true}).count(),0,'Old bookmark returns Home; retired module absent');
    assert.equal(await page.getByRole('heading',{name:'AI Speaking Academy'}).count(),0);
    if(width<800){
      await page.getByRole('button',{name:'More sections'}).click();
      assert.equal(await page.getByRole('group',{name:'More sections'}).getByRole('button',{name:'Speaking Academy'}).count(),0);
      await page.keyboard.press('Escape');
    }
    assert(!requested.some(k=>/speaking-lab|study_speaking_academy|study_mark_speaking_practice/.test(k)),'Retired APIs are never called');
    await fit(page,'Home after retired route '+width);
    assert.deepEqual(errors,[],'Unexpected browser exceptions');
    console.log('PASS '+engine+' browser fixture: '+width+'px dashboard, daily missions, word feedback, separate leaderboards, revision, achievements, retired speaking route and layout');
    await context.close();
  }
  // Completed learner: verify the real frontend independently of the SQL fixture.
  for(const [width,height] of (engine==='webkit'?[[390,844]]:[[1280,900],[390,844]])){
    const {context,requested}=await fixtureContext(width,height,true);
    const page=await context.newPage();
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    await page.goto(base);
    await waitVisible(page.locator('.goal-card[data-goal-state="master"]'));
    assert.equal(await page.locator('.goal-card .goal-trophy').count(),1);
    await page.getByRole('button',{name:'Open Master Hub'}).click();
    await waitVisible(page.getByRole('heading',{name:'Congratulations, Master!'}));
    await waitVisible(page.getByRole('heading',{name:'Daily Master Practice'}));
    await waitVisible(page.getByRole('heading',{name:'Weekly Master Challenge'}));
    await page.getByRole('button',{name:'Get certificate'}).click();
    await waitVisible(page.getByRole('heading',{name:'Certificate of Completion'}));
    await fit(page,'Master Hub certificate '+width);
    if(engine==='chromium'){
      const event=page.waitForEvent('download');
      await page.getByRole('button',{name:'Download certificate (SVG)'}).click();
      const download=await event;
      assert.match(download.suggestedFilename(),/^Brahmastra-Certificate-.*\.svg$/);
      const svg=await readFile(await download.path(),'utf8');
      assert(svg.includes('UI Learner &amp; मित्र')&&svg.includes('150 earned steps')&&svg.includes('Not an accredited language qualification'),'Certificate contains escaped learner name and completion record');
      await page.emulateMedia({media:'print'});
      assert.equal(await page.locator('.master-mode-grid').isVisible(),false,'Print excludes other hub sections');
      await page.emulateMedia({media:'screen'});
    }
    await page.getByRole('button',{name:'Hide certificate'}).click();
    await page.locator('.master-daily').getByRole('button',{name:'Start',exact:true}).click();
    await waitVisible(page.getByRole('heading',{name:'Master sample question'}));
    await page.locator('label.practice-option').filter({hasText:'go'}).click();
    await page.getByRole('button',{name:'Check answer'}).click();
    await waitVisible(page.getByText('Master server feedback.',{exact:true}));
    await page.getByRole('button',{name:'Finish questions'}).click();
    await page.getByRole('button',{name:'Submit master practice'}).click();
    await waitVisible(page.getByRole('heading',{name:'Excellent work!'}));
    await page.getByRole('button',{name:'Back to Master Hub',exact:true}).click();
    await waitVisible(page.locator('.master-daily').getByRole('button',{name:'View result'}));
    await page.getByRole('button',{name:/Beginner/}).click();
    await page.getByRole('button',{name:'Start revision'}).click();
    await waitVisible(page.getByRole('heading',{name:'Master sample question'}));
    await page.getByRole('button',{name:'Master Hub',exact:true}).click();
    await waitVisible(page.getByRole('button',{name:'Resume revision'}));
    assert(requested.includes('issue_master_certificate')&&requested.includes('finish_master_practice')&&!requested.includes('begin_practice'),'Master activity is separate from course progression');
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine+' Master Hub '+width+'px: certificate, daily result, revision resume and separate progression');
    await context.close();
  }
  // Check all three display modes on both browser engines, including saved language changes.
  for(const language of ['hi','en','both']){
    const {context,requested}=await fixtureContext(390,844,false,language,true);
    const page=await context.newPage();
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    await page.goto(base);
    const hi=language==='hi';
    await waitVisible(page.getByRole('heading',{name:hi?'आज के लक्ष्य':'Today’s missions'}));
    const dock=page.getByRole('navigation',{name:hi?'मोबाइल नेविगेशन':'Mobile navigation'});
    await dock.getByRole('button',{name:hi?'अभ्यास':'Practice',exact:true}).click();
    await page.getByRole('button',{name:hi?'प्रश्न शुरू करें':'Start questions'}).click();
    await waitVisible(page.getByRole('heading',{name:hi?'सही शब्द चुनें — मूल प्रश्न':'Choose the verb for this practice'}));
    const options=await page.locator('.practice-option input').evaluateAll(nodes=>nodes.map(n=>n.value));
    assert.deepEqual(options,hi?['पुस्तक','घर','पेड़','जल']:['go','book','sun','table'],'Original assigned answer values preserved');
    await page.locator('label.practice-option').first().click();
    const answerRequest=page.waitForRequest(r=>r.url().endsWith('/rpc/answer_practice'));
    await page.getByRole('button',{name:hi?'उत्तर जाँचें':'Check answer'}).click();
    const request=await answerRequest;
    assert.equal(request.postDataJSON().response.value,options[0],'Submitted answer unchanged');
    await waitVisible(page.getByRole('button',{name:hi?'अगला प्रश्न':'Next question'}));
    await fit(page,'Localized practice '+language);
    assert.equal(requested.filter(k=>k==='answer_practice').length,1);
    const secondPrompt=language==='en'?'Choose another verb':'दूसरा मूल प्रश्न';
    const secondOptions=language==='en'?['run','book','sun','table']:['जल','घर','पेड़','पुस्तक'];
    await page.getByRole('button',{name:hi?'अगला प्रश्न':'Next question'}).click();
    await waitVisible(page.getByRole('heading',{name:secondPrompt}));
    assert.deepEqual(await page.locator('.practice-option input').evaluateAll(nodes=>nodes.map(n=>n.value)),secondOptions);
    await page.goto(base+'/#setup');
    await waitVisible(page.getByRole('heading',{name:hi?'अध्ययन प्राथमिकताएँ':'Learning preferences'}));
    const langSelect=page.locator('.setup-page select').first();
    assert.equal(await langSelect.inputValue(),language);
    assert.deepEqual(await langSelect.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value)),['en','hi','both']);
    await langSelect.selectOption('both');
    await waitVisible(page.getByRole('heading',{name:'Learning preferences'}));
    await langSelect.selectOption('hi');
    await waitVisible(page.getByRole('heading',{name:'अध्ययन प्राथमिकताएँ'}));
    const nextLanguage=hi?'en':'hi';
    await langSelect.selectOption(nextLanguage);
    const patch=page.waitForRequest(r=>r.method()==='PATCH'&&new URL(r.url()).pathname.endsWith('/learning_plans'));
    await page.getByRole('button',{name:nextLanguage==='hi'?'प्राथमिकताएँ सहेजें':'Save preferences',exact:true}).click();
    const saved=await patch;
    assert.equal(saved.postDataJSON().language,nextLanguage,'Existing plan language persists unmodified');
    await waitVisible(page.getByRole('heading',{name:nextLanguage==='hi'?'प्रोफ़ाइल और रिमाइंडर':'Profile & reminders'}));
    await page.reload();
    await waitVisible(page.getByRole('heading',{name:nextLanguage==='hi'?'प्रोफ़ाइल और रिमाइंडर':'Profile & reminders'}));
    await page.goto(base+'/#practice');
    await waitVisible(page.getByRole('heading',{name:secondPrompt}));
    assert.deepEqual(await page.locator('.practice-option input').evaluateAll(nodes=>nodes.map(n=>n.value)),secondOptions,'Saved attempt stays intact after changing language');
    assert.equal(requested.filter(k=>k==='begin_practice').length,1,'Display setting never restarts practice');
    assert.deepEqual(errors,[],'No browser exceptions in '+language);
    await context.close();
    console.log('PASS '+engine+' saved display language '+language+': original prompts/options, saved preference, reload and resumed attempt');
  }
  // Check progress and mascot states with the Hindi display mode on a narrow phone.
  for(const [state,done] of [['partial',1],['done',2]]){
    const {context,requested}=await fixtureContext(320,720,false,'hi',false,state);
    const page=await context.newPage();await page.goto(base);
    const goal=page.locator('.goal-card');await waitVisible(goal);
    assert.equal(await goal.locator('progress').getAttribute('value'),String(done));
    assert.equal(await goal.locator('progress').getAttribute('max'),'2');
    assert.equal(await goal.getAttribute('data-goal-state'),state==='done'?'done':'active');
    assert.equal(await goal.locator(state==='done'?'.goal-trophy':'.goal-rocket').count(),1);
    assert.equal(await goal.getByText('आज का लक्ष्य',{exact:true}).count(),1);
    const goalBounds=await goal.boundingBox();assert(goalBounds&&goalBounds.height<=260,'Compact Hindi goal at 320px: '+JSON.stringify(goalBounds));
    await fit(page,'Goal '+state+' Hindi');
    assert(!requested.includes('begin_practice'),'Goal rendering does not start a practice attempt');
    await context.close();
  }
  console.log('PASS '+engine+' compact animated goal card: ready, partial, daily complete, course complete, Hindi and reduced motion');
  // Math Speed Lab uses a deterministic arithmetic engine and separate per-account device history.
  for(const [width,height,language] of [[1280,850,'en'],[320,720,'hi']]){
    const {context,requested}=await fixtureContext(width,height,false,language);
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const hi=language==='hi';await page.goto(base+'/#math');
    await waitVisible(page.getByRole('heading',{name:hi?'गणित स्पीड लैब':'Math Speed Lab',exact:true}));
    await fit(page,'Math hub '+language);
    await page.getByRole('combobox',{name:hi?'गणना विषय':'Calculation topic'}).selectOption('addition');
    await page.getByRole('button',{name:hi?/मानसिक गणित/:/Mental maths/}).click();
    await waitVisible(page.getByTestId('math-round'));
    for(let i=0;i<10;i++){
      const q=await page.getByTestId('math-question').textContent();
      const match=q.match(/^(\d+) \+ (\d+)$/);assert(match,'Math addition prompt must be numeric');
      let answer=String(Number(match[1])+Number(match[2]));
      if(hi)answer=answer.replace(/\d/g,n=>String.fromCharCode(0x966+Number(n)));
      await page.locator('#math-answer').fill(answer);
      await page.getByRole('button',{name:hi?'उत्तर जाँचें':'Check answer',exact:true}).click();
      await waitVisible(page.locator('.ml-feedback [data-verdict=correct]'));
      await page.getByRole('button',{name:i===9?(hi?'परिणाम देखें':'See results'):(hi?'अगला प्रश्न':'Next question'),exact:true}).click();
    }
    await waitVisible(page.getByTestId('math-result'));assert.match(await page.locator('.ml-result-score').textContent(),/10\s*\/\s*10/);
    await fit(page,'Math result '+language);
    await page.getByRole('button',{name:hi?'सभी खेल':'All games',exact:true}).click();
    await page.getByRole('button',{name:hi?'प्रगति':'Progress',exact:true}).last().click();
    await waitVisible(page.getByRole('heading',{name:hi?'आपकी गणित यात्रा':'Your math journey'}));
    await page.waitForFunction(id=>JSON.parse(localStorage.getItem('brahmastra-math-v1:'+id))?.[0]?.verified===true,user.id);
    const saved=await page.evaluate(id=>JSON.parse(localStorage.getItem('brahmastra-math-v1:'+id)),user.id);
    assert.equal(saved.length,1);assert.equal(saved[0].correct,10);assert.equal(saved[0].total,10);
    await page.getByRole('button',{name:hi?'रैंकिंग':'Ranking',exact:true}).click();
    await waitVisible(page.getByRole('heading',{name:hi?'गणित लीडरबोर्ड':'Math leaderboard'}));await waitVisible(page.getByText('100 XP',{exact:true}));
    assert(requested.includes('math-game')&&requested.includes('math_history')&&requested.includes('math_rank'));
    await page.reload();await waitVisible(page.getByTestId('math-lab'));
    assert.match(await page.locator('.ml-streak strong').textContent(),/^1/);
    await page.getByRole('button',{name:hi?'तरकीबें':'Tricks',exact:true}).click();
    await waitVisible(page.getByText('7,225',{exact:true}));
    await page.getByRole('button',{name:hi?'याद करें':'Memory',exact:true}).click();
    const card=page.locator('.ml-memory-grid button').first();await card.click();assert.equal(await card.locator('strong').textContent(),'12');
    await page.getByRole('button',{name:hi?'खेलें':'Play',exact:true}).click();
    await page.getByRole('button',{name:hi?/तेज़ गणना/:/Rapid fire/}).click();
    await waitVisible(page.getByTestId('math-round'));assert.equal(await page.getByTestId('math-option').count(),4);
    await page.getByTestId('math-option').first().click();
    await page.getByRole('button',{name:hi?'बाहर':'Exit',exact:true}).click();
    await page.getByRole('button',{name:hi?'छोड़ें':'Leave',exact:true}).click();
    await waitVisible(page.getByRole('heading',{name:hi?'अपना स्तर चुनें':'Choose your level'}));
    assert.equal(await page.evaluate(id=>JSON.parse(localStorage.getItem('brahmastra-math-v1:'+id)).length,user.id),1,'Abandoned round does not save');
    await fit(page,'Math mobile or desktop after playing');assert(!requested.includes('begin_practice'),'Math does not begin a language attempt');
    assert.deepEqual(errors,[],'Math page browser exceptions '+language);
    await context.close();
    console.log('PASS '+engine+' math lab '+language+': game answers, device streak, tricks, flashcards and responsive layout');
  }
  if(engine==='chromium'){
  const guest=await browser.newContext({viewport:{width:390,height:844}});
  const page=await guest.newPage();
  await page.goto(base);
  await waitVisible(page.getByRole('heading',{name:'Sign in to begin'}));
  assert.equal(await page.getByRole('button',{name:'Offline starter lessons'}).count(),0);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:25000});
  await guest.setOffline(true);
  await page.reload();
  await waitVisible(page.getByRole('heading',{name:'Offline Learning Hub'}));
  await page.getByRole('button',{name:'Writing',exact:true}).click();
  await page.locator('textarea').fill('Offline browser smoke test draft.');
  await page.getByRole('button',{name:'Save draft locally'}).click();
  await waitVisible(page.getByText('Draft saved on this device.'));
  await page.reload();
  await waitVisible(page.getByRole('heading',{name:'Offline Learning Hub'}));
  await page.getByRole('button',{name:'Writing',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('textarea')?.value==='Offline browser smoke test draft.');
  assert.equal(await page.locator('textarea').inputValue(),'Offline browser smoke test draft.');
  await fit(page,'Offline writing');
  console.log('PASS browser offline: cached production shell, offline reload and IndexedDB draft persistence');
  await guest.close();
  }
  }
}finally{
  await browser?.close();server.kill();
}
