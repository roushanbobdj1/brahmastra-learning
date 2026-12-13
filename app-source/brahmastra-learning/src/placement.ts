import { levels, type Level, type Track } from './types';

export type CheckQuestion = {
  prompt: string;
  choices: readonly string[];
  correct: number;
};
const item = (prompt: string, choices: string[], correct: number): CheckQuestion => ({ prompt, choices, correct });

export const placementQuestions: Record<Track, CheckQuestion[]> = {
  en: [
    item('Choose a greeting for the start of the day.', ['Good night', 'Good morning', 'Goodbye'], 1),
    item('Choose the correct sentence.', ['She are a student.', 'She be a student.', 'She is a student.'], 2),
    item('Choose the correct form. Yesterday, I ___ to the library.', ['went', 'go', 'going'], 0),
    item('Which request is polite and clear?', ['Can book now.', 'Could you lend me the book, please?', 'Give book.'], 1),
    item('Choose the intended meaning. “We will leave unless it rains.”', ['We will leave only if it rains.', 'We will stay whether it rains or not.', 'We will leave if it does not rain.'], 2),
    item('Which best summarises “The trip moved to Friday because the bus was unavailable on Thursday”?', ['A bus problem moved the trip to Friday.', 'The trip was cancelled.', 'The bus arrived early on Friday.'], 0),
    item('Which sentence makes a careful claim from a single example?', ['One trial proves the method works for everyone.', 'This trial suggests the method can help in this setting.', 'The method will never fail again.'], 1),
    item('Your colleague needs to revise a chart. Which feedback gives a usable next step?', ['You need to do better.', 'The chart is bad.', 'Add a label to the vertical axis so readers know what the numbers measure.'], 2),
    item('Which reply engages fairly with a counterargument?', ['Your cost concern is valid. Could a short trial show whether the savings justify it?', 'Anyone who objects is wrong.', 'Let’s avoid discussing the cost.'], 0),
    item('A release note says a fix may reduce failures. Which wording keeps that uncertainty for learners?', ['The fix guarantees zero failures.', 'The fix should reduce failures, and we will check whether it does.', 'All failures have already ended.'], 1),
  ],
  hi: [
    item('सुबह मिलने पर उपयुक्त अभिवादन कौन-सा है?', ['विदा', 'सुप्रभात', 'शुभ रात्रि'], 1),
    item('सही वाक्य चुनिए।', ['मैं घर जा रहा हूँ।', 'मैं घर जा रहे हैं।', 'मैं घर जाते हो।'], 0),
    item('सही शब्द चुनिए। कल मीना बाज़ार ___।', ['जाती है', 'जाएगी', 'गई थी'], 2),
    item('किताब माँगने का विनम्र तरीका कौन-सा है?', ['अभी किताब दो।', 'क्या आप मुझे किताब दे सकते हैं?', 'किताब कहाँ गई?'], 1),
    item('“बारिश हुई तो कार्यक्रम टल जाएगा।” इसका अर्थ क्या है?', ['बारिश होने पर कार्यक्रम बाद में होगा।', 'कार्यक्रम हमेशा समय पर होगा।', 'कार्यक्रम पहले ही समाप्त हो गया।'], 0),
    item('“गुरुवार को बस नहीं मिली, इसलिए यात्रा शुक्रवार को होगी।” इसका सही सार क्या है?', ['यात्रा रद्द हो गई।', 'शुक्रवार को बस भी नहीं मिलेगी।', 'बस की वजह से यात्रा शुक्रवार को होगी।'], 2),
    item('एक छोटे परीक्षण के बाद कौन-सा निष्कर्ष उचित है?', ['अब यह तरीका हर जगह काम करेगा।', 'इस परीक्षण में तरीका उपयोगी लगा, आगे और जाँच चाहिए।', 'इसके असफल होने की कोई संभावना नहीं है।'], 1),
    item('प्रस्तुति पर कौन-सी प्रतिक्रिया बदलने योग्य बात बताती है?', ['तीसरी स्लाइड में दोनों आँकड़ों के साथ महीने लिख दीजिए।', 'कुल मिलाकर ठीक नहीं है।', 'पहले से बेहतर बनाइए।'], 0),
    item('आपत्ति का निष्पक्ष उत्तर कौन-सा है?', ['आपकी आपत्ति का कोई आधार नहीं है।', 'खर्च पर बात ही नहीं करेंगे।', 'खर्च की चिंता वाजिब है। पहले कम खर्च वाला छोटा परीक्षण कर सकते हैं।'], 2),
    item('खबर है कि बदलाव से समस्या कम हो सकती है। कौन-सा वाक्य अनिश्चितता बनाए रखता है?', ['समस्या पूरी तरह दूर हो गई।', 'बदलाव से समस्या कम हो सकती है, हम परिणाम देखेंगे।', 'समस्या अब कभी नहीं होगी।'], 1),
  ],
};

export function recommendLevel(track: Track, answers: readonly number[], questions = placementQuestions[track]): Level {
  const firstGap = levels.findIndex((_, band) =>
    questions.slice(band * 2, band * 2 + 2).some((question, index) => question.correct !== answers[band * 2 + index])
  );
  return levels[firstGap < 0 ? levels.length - 1 : firstGap];
}
