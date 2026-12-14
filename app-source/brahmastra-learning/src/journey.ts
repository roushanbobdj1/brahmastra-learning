import { addDays, dayIn, saveProfile, saveReminder, supabase } from './api';
import { levels } from './types';
import type { LearningPlan, Level, Lesson, Progress, Reminder, WordReview } from './types';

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

export const writingLessons: Lesson[] = [
  { id:'en-professional-letter', track:'en', level:'Intermediate', title:'Write a formal letter', description:'Purpose, evidence, request and respectful closing.', minutes:15, core_minutes:10,
    explanation:'Start with the recipient and subject. In the first paragraph state why you are writing. Explain the relevant facts, make one specific request, then close politely. Revise for dates, clarity and tone.',
    examples:[['Subject: Request for a course certificate','State the purpose clearly.'],['I completed the course on 12 December. Could you please send my certificate by Friday?','Give a fact and a specific request.']],
    prompt:'Write a formal letter requesting a course completion certificate. Include a subject, date, reason, deadline and polite closing.',
    model:'Subject: Request for course certificate\nDear Coordinator,\nI completed the course on 12 December. I need the completion certificate for my application. Could you please email it by Friday? Please let me know if you need further details.\nYours sincerely,\nA learner' },
  { id:'hi-formal-application', track:'hi', level:'Intermediate', title:'औपचारिक आवेदन लिखें', description:'विषय, कारण, अनुरोध और विनम्र समापन।', minutes:15, core_minutes:10,
    explanation:'प्राप्तकर्ता और विषय से शुरू करें। पहले अनुच्छेद में उद्देश्य, फिर आवश्यक तथ्य और स्पष्ट अनुरोध लिखें। अंत में विनम्र समापन करें। मात्रा, तिथि और नाम की जाँच करें।',
    examples:[['विषय: अवकाश के लिए आवेदन','विषय छोटा और स्पष्ट रखें।'],['कृपया मुझे 15 दिसंबर को एक दिन का अवकाश प्रदान करें।','तिथि और अनुरोध स्पष्ट हैं।']],
    prompt:'एक दिन के अवकाश के लिए आवेदन लिखें। संबोधन, विषय, कारण, तिथि और समापन शामिल करें।',
    model:'सेवा में,\nप्रधानाचार्य महोदय,\nविषय: एक दिन के अवकाश के लिए आवेदन\nमहोदय,\nस्वास्थ्य कारणों से मैं 15 दिसंबर को उपस्थित नहीं हो सकूँगा। कृपया मुझे एक दिन का अवकाश प्रदान करें। मैं छूटा हुआ कार्य पूरा कर दूँगा।\nधन्यवाद।\nभवदीय,\nएक विद्यार्थी' },
];

export function defaultPlan(name='Learner'): LearningPlan {
  return { display_name:name, language:'en', knowledge:'both', start_level:'Beginner', target_level:'Intermediate',
    target_days:90, minutes:20, leaderboard:false, created_at:new Date().toISOString() };
}
export async function loadJourney(userId: string): Promise<{plan: LearningPlan|null; reviews: WordReview[]; vocabulary: Word[]}> {
  if (!supabase) return {plan:null,reviews:[],vocabulary:words};
  const [a,b,c]=await Promise.all([
    supabase.from('learning_plans').select('*').eq('user_id',userId).maybeSingle(),
    supabase.from('word_reviews').select('word_id,next_on,strength').eq('user_id',userId),
    supabase.from('vocabulary').select('id,en,hi,example,level').eq('published',true).order('level').limit(500),
  ]);
  if(a.error) throw new Error(a.error.message);
  if(b.error) throw new Error(b.error.message);
  if(c.error) throw new Error(c.error.message);
  return {plan:a.data as LearningPlan|null,reviews:(b.data??[]) as WordReview[],vocabulary:(c.data??[]) as Word[]};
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
export function coursePath(lessons:Lesson[], plan:LearningPlan, progress:Progress[]) {
  const chosen=plan.language==='both'?['en','hi']:[plan.language];
  const lower=levels.indexOf(plan.start_level),upper=levels.indexOf(plan.target_level);
  const list=lessons.filter(l=>chosen.includes(l.track)&&levels.indexOf(l.level)>=lower&&levels.indexOf(l.level)<=Math.max(lower,upper));
  const ordered=plan.language==='both'?list.sort((a,b)=>levels.indexOf(a.level)-levels.indexOf(b.level)||a.track.localeCompare(b.track)):list;
  const done=new Set(progress.map(p=>p.lesson_id));
  const remaining=ordered.filter(l=>!done.has(l.id));
  const days=Math.ceil(remaining.reduce((sum,l)=>sum+l.minutes,0)/Math.max(10,plan.minutes-5));
  return {ordered,remaining,next:remaining[0],days,done:ordered.length-remaining.length};
}
