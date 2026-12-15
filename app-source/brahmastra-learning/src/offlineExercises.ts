import type { Exercise } from './offlineStore';
import type { Word } from './journey';
import { shuffleGameItems,wordChoices } from './gameLogic';
export const grammarExercises:Exercise[] = [
  {prompt:'She ___ to school every day.',options:['go','goes','going','gone'],answer:1,explanation:'Use goes with she in the simple present.'},
  {prompt:'They ___ playing football now.',options:['is','am','are','be'],answer:2,explanation:'They takes are in the present continuous.'},
  {prompt:'I saw ___ elephant at the zoo.',options:['a','an','the one','some'],answer:1,explanation:'Use an before a vowel sound.'},
  {prompt:'Choose the correct past tense: We ___ yesterday.',options:['arrive','arrives','arriving','arrived'],answer:3,explanation:'Arrived is the simple past of arrive.'},
  {prompt:'This book belongs to Rina. It is ___.',options:['her','hers','she','herself'],answer:1,explanation:'Hers is a possessive pronoun used without a noun.'},
  {prompt:'There ___ two chairs in the room.',options:['is','am','are','was'],answer:2,explanation:'Use there are for plural nouns.'},
  {prompt:'I have lived here ___ 2022.',options:['for','since','at','during'],answer:1,explanation:'Since introduces a starting point in time.'},
  {prompt:'Which sentence is correct?',options:['He do his work.','He does his work.','He doing his work.','He done his work every day.'],answer:1,explanation:'He takes does in the simple present.'},
  {prompt:'सही वाक्य चुनिए।',options:['लड़की पढ़ता है।','लड़की पढ़ती है।','लड़की पढ़ते हैं।','लड़की पढ़ता हूँ।'],answer:1,explanation:'लड़की स्त्रीलिंग एकवचन है, इसलिए पढ़ती है सही है।'},
  {prompt:'“किताब” का बहुवचन क्या है?',options:['किताबें','किताबों का','किताबी','किताब वाला'],answer:0,explanation:'कर्ता के रूप में किताब का बहुवचन किताबें होता है।'},
  {prompt:'मैं कल बाज़ार ___। (भविष्य काल, पुरुष वक्ता)',options:['गया','जाता था','जाऊँगा','गए'],answer:2,explanation:'जाऊँगा भविष्य काल का रूप है।'},
  {prompt:'“मीठा” का विलोम चुनिए।',options:['मधुर','नरम','कड़वा','सुगंधित'],answer:2,explanation:'मीठा और कड़वा विपरीत स्वाद व्यक्त करते हैं।'},
  {prompt:'“वह धीरे चलता है।” में क्रिया-विशेषण कौन-सा है?',options:['वह','धीरे','चलता','है'],answer:1,explanation:'धीरे बताता है कि चलने की क्रिया कैसे होती है।'},
  {prompt:'“हम” के साथ सही क्रिया चुनिए: हम घर ___।',options:['जाता हूँ','जाती है','जाते हैं','जाता है'],answer:2,explanation:'हम के साथ जाते हैं बहुवचन का सही रूप है।'}
];
export function vocabularyExercises(bank:Word[],language:'en'|'hi',seed:number):Exercise[] {
  const unique=[...new Map(bank.map(w=>[w.id,w])).values()];
  return shuffleGameItems(unique,seed).slice(0,10).flatMap((word,i)=>{
    const options=wordChoices(word,unique,language,seed+i,4);
    const meaning=(w:Word)=>language==='en'?w.hi:w.en;
    if(options.length<2)return [];
    return [{prompt:language==='en'?'Meaning of “'+word.en+'”?':'“'+word.hi+'” का अंग्रेज़ी अर्थ?',options:options.map(meaning),answer:options.findIndex(w=>w.id===word.id),explanation:word.en+' = '+word.hi+'. '+word.example}];
  });
}
export function grammarRound(seed:number) {
  return shuffleGameItems(grammarExercises,seed).slice(0,10).map(q=>{
    const options=shuffleGameItems(q.options,seed+q.prompt.length);
    return {...q,options,answer:options.indexOf(q.options[q.answer])};
  });
}
