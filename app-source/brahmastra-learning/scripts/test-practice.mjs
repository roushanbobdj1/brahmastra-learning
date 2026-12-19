import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url).pathname;
const db=new PGlite();
import {bootstrapTestDb} from './test-db-bootstrap.mjs';
await bootstrapTestDb(db);
if (process.env.PRACTICE_SIMULATION === 'smoke') {
  await db.exec("set brahmastra.test_generation_smoke = 'on'");
}
for(const n of ['practice_flow.sql','smart_questions.sql','completion_days.sql','generation_automation.sql','game_questions.sql','smart_ai_v2.sql','practice-generator-quality.sql','practice-editorial-diversity.sql','quality_backfill.sql','daily_practice_v3.sql','four_option_bank.sql','timed_challenge_leaderboards.sql','offline-learning.sql','challenge-board-pages.sql','daily-missions.sql','learning-extras.sql','speaking-retired.sql','scale-indexes.sql','adaptive-pace.sql','master-hub.sql','live-dashboard.sql','backend-scale.sql']){
 const start=Date.now();
 try {await db.exec(await readFile(root+'/tests/'+n,'utf8'));console.log('PASS',n,Date.now()-start,'ms');}
 catch(e){console.error('FAIL',n,e.message,e.where);process.exitCode=1;break;}
}

await db.close();
