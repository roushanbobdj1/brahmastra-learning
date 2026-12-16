import { addDays, dayIn, saveProfile, saveReminder, supabase } from './api';
import { levels } from './types';
import { getPublishedVocabulary } from './vocabularyCache';
import type { LearningPlan, Level, Reminder, WordReview } from './types';

export type Word = { id: string; en: string; hi: string; example: string; level: Level };
export const words: Word[] = [
  { id:'observe', en:'observe', hi:'ध्यान से देखना', example:'Observe what happens before you decide.', level:'Beginner' },
  { id:'request', en:'request', hi:'अनुरोध', example:'Write a clear request with a deadline.', level:'Beginner' },
  { id:'confirm', en:'confirm', hi:'पुष्टि करना', example:'Please confirm the meeting time.', level:'Beginner' },
  { id:'compare', en:'compare', hi:'तुलना करना', example:'Compare two reliable sources.', level:'Foundation' },
  { id:'evidence', en:'evidence', hi:'प्रमाण', example:'Give evidence for your claim.', level:'Foundation' },
  { id:'summarise', en:'summarise', hi:'सारांश बनाना', example:'Summarise the main point in one sentence.', level:'Foundation' },
  { id:'clarify', en:'clarify', hi:'स्पष्ट करना', example:'Ask a question to clarify the plan.', level:'Intermediate' },
  { id:'perspective', en:'perspective', hi:'दृष्टिकोण', example:'Consider another perspective.', level:'Intermediate' },
  { id:'implication', en:'implication', hi:'निहितार्थ', example:'Explain the implication of this decision.', level:'Advanced' },
  { id:'counterargument', en:'counterargument', hi:'प्रतितर्क', example:'Address the counterargument fairly.', level:'Advanced' },
  { id:'nuance', en:'nuance', hi:'सूक्ष्म अंतर', example:'The answer requires nuance.', level:'Master' },
  { id:'synthesis', en:'synthesis', hi:'समेकन', example:'Write a synthesis of both views.', level:'Master' },
];

export function defaultPlan(name='Learner'): LearningPlan {
  return { display_name:name, language:'en', knowledge:'both', start_level:'Beginner', target_level:'Intermediate',
    target_days:90, minutes:20, leaderboard:false, created_at:new Date().toISOString() };
}
export type VocabularyScope='all'|`spotlight:${Level}`|`games:${Level}`;
export async function loadJourney(userId:string):Promise<{plan:LearningPlan|null}> {
  if(!supabase)return {plan:null};
  const result=await supabase.from('learning_plans').select('*').eq('user_id',userId).maybeSingle();
  if(result.error)throw new Error(result.error.message);
  return {plan:result.data as LearningPlan|null};
}
// Only an explicit offline download needs every level. Home is bounded; games load eligible levels.
export async function loadVocabulary(scope:VocabularyScope):Promise<Word[]> {
  const client=supabase;
  const [kind,level]=scope.split(':');
  const eligible=levels.slice(0,levels.indexOf(level as Level)+2);
  if(!client)return scope==='all'?words:words.filter(w=>kind==='spotlight'?w.level===level:eligible.includes(w.level));
  return getPublishedVocabulary(async()=>{
    const bank:Word[]=[];
    let after:string|undefined;
    const limit=kind==='spotlight'?80:500;
    for(;;){
      let query=client.from('vocabulary').select('id,en,hi,example,level').eq('published',true);
      if(kind==='spotlight')query=query.eq('level',level);
      if(kind==='games')query=query.in('level',eligible);
      if(after!==undefined)query=query.gt('id',after);
      const page=await query.order('id').limit(limit);
      if(page.error)throw new Error(page.error.message);
      const rows=(page.data??[]) as Word[];
      bank.push(...rows);
      if(kind==='spotlight'||rows.length<limit)break;
      after=rows[rows.length-1].id;
    }
    return bank;
  },scope);
}
export async function saveJourney(userId:string, plan:LearningPlan, reminder:Reminder, timezone:string) {
  if(!supabase) throw new Error('Cloud connection is unavailable.');
  await saveProfile(userId,{track:plan.language==='hi'?'hi':'en',goal:plan.minutes,timezone});
  await saveReminder(userId,reminder);
  const key=plan.language==='hi'?'brahmastra_hindi_starting_level':'brahmastra_english_starting_level';
  const update=await supabase.auth.updateUser({data:{[key]:plan.start_level}});
  if(update.error) throw new Error(update.error.message);
  // The plan is the completion marker: save it only after all setup preferences succeed.
  // A plan loaded from the database can also contain protected columns such as user_id.
  const preferences = {
    display_name: plan.display_name,
    language: plan.language,
    knowledge: plan.knowledge,
    start_level: plan.start_level,
    target_level: plan.target_level,
    target_days: plan.target_days,
    minutes: plan.minutes,
    leaderboard: plan.leaderboard,
    theme: plan.theme ?? 'violet',
  };
  const { data, error: updateError } = await supabase.from('learning_plans')
    .update({ ...preferences, updated_at: new Date().toISOString() }).eq('user_id',userId).select('user_id').maybeSingle();
  if (updateError) throw new Error(updateError.message);
  if (data) return;
  const {error}=await supabase.from('learning_plans').insert({user_id:userId,...preferences});
  if(error) throw new Error(error.message);
}
export async function reviewWord(userId:string, word:Word, correct:boolean, current?:WordReview, timezone='Asia/Kolkata') {
  if(!supabase) throw new Error('Sign in to save your words.');
  const strength=correct?Math.min((current?.strength??0)+1,5):0;
  const delay=correct?[1,2,4,7,14,30][strength]:1;
  const {error}=await supabase.from('word_reviews').upsert({user_id:userId,word_id:word.id,strength,next_on:addDays(dayIn(timezone),delay)});
  if(error) throw new Error(error.message);
}
