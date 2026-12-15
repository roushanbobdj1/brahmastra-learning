// Browser regression checks for the built app, using isolated test data only.
// No real Supabase credentials or production mutations.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(process.env.BROWSER_SMOKE_MODULE_ROOT + '/package.json');
const { chromium, webkit, devices } = require('playwright-core');
const engine=process.env.BROWSER_ENGINE==='webkit'?'webkit':'chromium';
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
const overview={placed:true,step:2,level:'Beginner',today,last_advanced:today,learning_day:2,completed_days:1,placement:null,attempt:null};
const top=(kind)=>[
  {position:1,name:kind==='daily_quiz'?'Quiz Champion':'News Champion',score:10,total:10,seconds:50,mine:false},
  {position:2,name:'Second Learner',score:10,total:10,seconds:65,mine:false},
  {position:3,name:'Third Learner',score:9,total:10,seconds:40,mine:false}
];
const myEntry={position:4,name:'UI Learner',score:8,total:10,seconds:70,mine:true};
async function waitVisible(locator){await locator.waitFor({state:'visible',timeout:18000});}
async function fit(page,label){
  const widths=await page.evaluate(()=>({document:document.documentElement.scrollWidth,viewport:innerWidth}));
  assert(widths.document<=widths.viewport+3,label+' horizontal overflow '+JSON.stringify(widths));
}
async function fixtureContext(width,height){
  const context=await browser.newContext({...((engine==='webkit'&&width<800)?devices['iPhone 13']:{}),viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  const requested=[];
  let reviewed=false;
  let selfPractised=false;
  await context.addInitScript(value=>localStorage.setItem('sb-smoke-test-auth-token',JSON.stringify(value)),session);
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===base)return route.continue();
    if(url.hostname!=='smoke-test.supabase.co')return route.abort();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS','content-type':'application/json'};
    if(req.method()==='OPTIONS')return route.fulfill({status:200,headers,body:''});
    const key=url.pathname.split('/').at(-1);
    requested.push(key);
    let payload;
    if(url.pathname==='/auth/v1/user')payload=user;
    else if(key==='is_content_admin')payload=false;
    else if(key==='learning_plans')payload=[plan];
    else if(key==='profiles')payload=[{track:'en',goal:20,timezone:'Asia/Kolkata'}];
    else if(key==='reminders')payload=[{enabled:false,local_time:'19:30',weekdays:[0,1,2,3,4,5,6],timezone:'Asia/Kolkata'}];
    else if(key==='word_reviews')payload=[];
    else if(key==='vocabulary')payload=vocabulary;
    else if(key==='practice_overview')payload=overview;
    else if(key==='practice_history')payload=[{day:today,step:1,score:18,total:20,passed:true,attempt:1}];
    else if(key==='study_daily_missions')payload={day:today,quiz_done:true,quiz_ready:true,news_ready:true,news_answered:4};
    else if(key==='study_revision_items')payload=[{key:'a'.repeat(32),source:'quiz',day:'2026-12-15',prompt:'Choose the verb',language:'en',options:['go','book','sun','table'],solution:'go',explanation:'Go is a verb.',tip:'',reviewed}];
    else if(key==='study_mark_revision'){reviewed=req.postDataJSON().reviewed;payload=null;}
    else if(key==='study_achievement_counts')payload={practice:1,perfect_quiz:1,news:0,words:2,writing:0,revision:reviewed?1:0,speaking:0};
    else if(key==='study_speaking_academy')payload={practiced:selfPractised?[{language:'hi',topic:'routine',date:today}]:[],coached:[],history:[],used:0};
    else if(key==='study_mark_speaking_practice'){selfPractised=true;payload=null;}
    else if(key==='speaking-lab'&&req.postDataJSON()?.mode==='status')payload={enabled:width===1280};
    else if(key==='speaking-lab'){
      requested.push('speaking-lab-audio');
      const args=req.postDataJSON(),wav=Buffer.from(args.audio,'base64');
      assert.equal(args.language,'hi');assert.equal(args.topic,'routine');assert.equal(args.adult,true);assert.equal(args.consent,true);assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.toString('ascii',8,12),'WAVE');assert.equal(wav.readUInt32LE(24),16000);assert.equal(wav.readUInt16LE(22),1);assert(wav.length>=32044&&wav.length<=960044);
      payload={feedback:{understandable:true,strength:'Good effort.',improve:'Speak slowly.',example:'मैं सुबह उठता हूँ।',practice:'Repeat the sentence.',transcript:'मैं सुबह उठता हूँ।',corrected:'मैं सुबह उठता हूँ।',grammar:'Good sentence.',clarity:'Clear.',pronunciation:'No clear error.',nextQuestion:'फिर आप क्या करते हैं?',grammarState:'good',clarityState:'good',taskState:'good'}};
    }
    else if(key==='study_quiz_history')payload=[];
    else if(key==='get_challenge_leaderboard_page'){
      const args=req.postDataJSON();const entries=[...top(args.challenge),myEntry];
      payload={day:today,opted:true,top:entries.slice(0,3),entries:args.page_size?entries.slice(args.page_offset,args.page_offset+args.page_size):[],total_count:4,my_entry:myEntry,my_row:4};
    }else if(key==='study_leaderboard')payload={entries:[],my_rank:null};
    else return route.fulfill({status:400,headers,body:JSON.stringify({message:'Unexpected fixture endpoint: '+key})});
    return route.fulfill({status:200,headers,body:JSON.stringify(payload)});
  });
  return {context,requested};
}
try{
  for(let i=0;i<50;i++){try{if((await fetch(base)).ok)break;}catch{}await pause(200);}
  browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  for(const [width,height] of (engine==='webkit'?[[390,844]]:[[1280,900],[390,844],[320,720]])){

    const {context,requested}=await fixtureContext(width,height);
    const page=await context.newPage();
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    await page.goto(base);
    await waitVisible(page.getByRole('heading',{name:'Today’s missions'}));
    await waitVisible(page.getByText('2/3 missions complete'));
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
    await waitVisible(page.getByText('2 / 9 badges earned'));
    assert.equal(await page.locator('.achievement.earned').count(),2);
    await fit(page,'Achievements '+width);
    await page.goto(base+'/#speaking');
    await waitVisible(page.getByRole('heading',{name:'AI Speaking Academy'}));
    await page.getByRole('button',{name:'हिन्दी',exact:true}).click();
    await page.getByLabel('Choose a topic').selectOption('1');
    assert.equal(await page.getByLabel('Choose a topic').locator('option').count(),50);
    await waitVisible(page.getByRole('heading',{name:'मेरी दिनचर्या'}));
    if(width===1280){
      await page.getByRole('button',{name:'Start recording'}).click();
      await waitVisible(page.getByRole('button',{name:'Stop recording'}));
      await pause(1800);
      await page.getByRole('button',{name:'Stop recording'}).click();
      await waitVisible(page.getByRole('button',{name:'Check with AI'}));
      assert.equal(await page.getByRole('button',{name:'Check with AI'}).isDisabled(),true);
      assert(!requested.includes('speaking-lab-audio'),'Recording must never upload before consent');
      await page.getByRole('button',{name:'Mark self-practised'}).click();
      await waitVisible(page.getByText('Self-practice saved. This is not an AI assessment.'));
      await page.getByLabel('I am 18 or older.').check();
      await page.getByLabel(/I agree to send this recording/).check();
      await page.getByRole('button',{name:'Check with AI'}).click();
      await waitVisible(page.getByRole('heading',{name:'Your speaking feedback'}));
      await waitVisible(page.getByText('Speak slowly.',{exact:true}));
      await waitVisible(page.getByText('What AI heard (approximate)'));
      assert.equal(requested.filter(k=>k==='speaking-lab-audio').length,1);
    }else{
      await waitVisible(page.getByText(/Cloud feedback is disabled until/));
      assert.equal(await page.getByRole('button',{name:'Check with AI'}).count(),0);
    }
    await page.getByRole('button',{name:'Device compatibility check'}).click();
    await waitVisible(page.getByText('Browser capabilities (not a physical microphone test)'));
    if(width<800){
      // Force permission refusal in the browser, exercising actual app error handling.
      await page.evaluate(()=>{if(navigator.mediaDevices)Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:()=>Promise.reject(new DOMException('Denied for test','NotAllowedError'))});});
      await page.getByRole('button',{name:'Start recording'}).click();
      await waitVisible(page.getByRole('alert'));
      assert.match(await page.getByRole('alert').innerText(),/Microphone permission was denied|Microphone recording is unavailable/);
      assert(!requested.includes('speaking-lab-audio'));
    }
    await fit(page,'Speaking '+width);
    assert.deepEqual(errors,[],'Unexpected browser exceptions');
    console.log('PASS '+engine+' browser fixture: '+width+'px dashboard, daily missions, word feedback, separate leaderboards, revision, achievements, speaking UI and layout');
    await context.close();
  }
  if(engine==='chromium'){
  const guest=await browser.newContext({viewport:{width:390,height:844}});
  const page=await guest.newPage();
  await page.goto(base);
  await waitVisible(page.getByRole('button',{name:'Offline starter lessons'}));
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:25000});
  await page.getByRole('button',{name:'Offline starter lessons'}).click();
  await waitVisible(page.getByRole('heading',{name:'Offline Learning Hub'}));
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
}finally{
  await browser?.close();server.kill();
}
