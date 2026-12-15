import type { PracticeItem } from './Practice';
type Note={rule:string;example?:string};
export function practiceNote(item:PracticeItem):Note{
 if(item.learning_note)return {rule:item.learning_note};
 const hi=item.language==='hi',p=(item.prompt+' '+(item.skill??'')).toLowerCase();
 if(item.format==='paired')return {rule:hi?'दोनों छोटे प्रश्न अलग-अलग हल करें और सही उत्तरों वाली जोड़ी चुनें।':'Solve each mini-question separately, then select the combination with both correct answers.'};
 if(/letter|alphabet|अक्षर|स्वर|व्यंजन|मात्रा/.test(p))return hi?
  {rule:'अक्षर की आकृति और ध्वनि पहचानें। स्वर स्वतंत्र रूप से बोले जाते हैं; व्यंजन के साथ स्वर जुड़ सकता है।'}:
  {rule:'Compare letter shapes carefully. Capital and lowercase forms represent the same letter.'};
 if(/greeting|greet|मुलाकात|अभिवादन/.test(p))return hi?
  {rule:'समय और परिस्थिति के अनुसार अभिवादन चुनें। मिलने और विदा होने के शब्द अलग हो सकते हैं।'}:
  {rule:'Choose a greeting that fits the time and situation. Starting and ending a conversation use different expressions.'};
 if(/pronoun|am.is.are|subject.verb|tense|verb|simple present|काल|क्रिया|सर्वनाम/.test(p))return hi?
  {rule:'पहले कर्ता, वचन और काल पहचानें। फिर उसी के अनुसार क्रिया या सर्वनाम चुनें।',example:'वह खेलता है। वे खेलते हैं।'}:
  {rule:'Identify the subject and tense first. Check whether the verb agrees with the subject.',example:'Example: They walk; he walks.'};
 if(item.type==='arrangement')return hi?
  {rule:'पहले वाक्य का अर्थ समझें। कर्ता, कर्म और क्रिया की भूमिका पहचानकर स्वाभाविक क्रम बनाएँ।'}:
  {rule:'Find the subject, verb and object; put the sentence in a natural order, then check punctuation.'};
 if(item.type==='matching')return hi?
  {rule:'हर शब्द का अर्थ सोचें। पहले निश्चित जोड़ियाँ मिलाएँ, फिर बाकी विकल्प जाँचें।'}:
  {rule:'Match each item to its meaning or grammatical partner. Start with the pairs you know, then eliminate used choices.'};
 if(item.type==='translation'||item.type==='meaning')return hi?
  {rule:'केवल शब्दों का नहीं, पूरे वाक्य का अर्थ देखें। संदर्भ के अनुसार सही अर्थ चुनें।'}:
  {rule:'Read for meaning before translating. Check that the target expression preserves the original idea and tense.'};
 if(item.type==='fill'||/___|missing word/.test(p))return hi?
  {rule:'खाली जगह से पहले और बाद के शब्द पढ़ें। अर्थ, लिंग, वचन और काल से मेल खाने वाला शब्द चुनें।'}:
  {rule:'Read the whole sentence before filling the gap. Decide which word class and grammatical form fit the context.'};
 if(/passage|comprehension|read the|paragraph|अनुच्छेद|गद्यांश/.test(p))return hi?
  {rule:'पहले प्रश्न पढ़ें, फिर पाठ में संबंधित वाक्य खोजें। उत्तर उसी जानकारी पर आधारित रखें।'}:
  {rule:'Read the question first, find supporting details in the passage, and avoid assumptions beyond the text.'};
 if(/correct|correction|draft|sudhaaro|सुधार|शुद्ध/.test(p))return hi?
  {rule:'अर्थ, वाक्य क्रम, वर्तनी और व्याकरण की जाँच करें। सही विकल्प मूल बात को बनाए रखता है।'}:
  {rule:'Compare the original sentence with each choice. Check agreement, word order, clarity and meaning.'};
 return {rule:hi?'प्रश्न का संदर्भ समझें। हर विकल्प को पढ़कर अर्थ और व्याकरण के आधार पर सही विकल्प चुनें।':'Identify the skill being tested, read every choice, and eliminate options that do not fit the meaning or grammar.'};
}
