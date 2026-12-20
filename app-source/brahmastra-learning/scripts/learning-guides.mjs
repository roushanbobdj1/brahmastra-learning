// Public examples only. Never read an account, private bank or learner history.
export const guides = [
  {
    slug:'english-grammar', route:'practice', title:'English grammar practice', 
    description:'Practise English sentence formation, subject–verb agreement and punctuation with short exercises and explained answers.',
    intro:'Start with the person or thing doing the action. In the simple present, a singular subject such as “my sister” usually takes a verb ending in s. With “I”, “you” or a plural subject, use the base form.',
    examples:[
      ['My sister ___ to school. (walk / walks)', 'My sister walks to school. “My sister” means one person, so use walks.'],
      ['Change “The bird sings.” to the plural.', 'The birds sing. Both the noun and its verb change.'],
      ['Correct the capitals in “we visit jaipur on friday.”', 'We visit Jaipur on Friday. Capitalise the first word, city and day of the week.']
    ]
  },
  {
    slug:'hindi-vyakaran', route:'practice', lang:'hi', title:'हिंदी व्याकरण अभ्यास',
    description:'संज्ञा, सर्वनाम और क्रिया पहचानना सीखें। आसान वाक्यों से अभ्यास करें और हर सवाल का जवाब कारण सहित पढ़ें।',
    intro:'वाक्य में किसी व्यक्ति, जगह या वस्तु के नाम को संज्ञा कहते हैं। नाम की जगह आने वाला शब्द सर्वनाम है। काम या स्थिति बताने वाला शब्द क्रिया है। पहले काम पहचानें, फिर पूछें कि वह काम कौन कर रहा है।',
    examples:[
      ['“मीरा ने पतंग उड़ाई।” इसमें संज्ञा कौन-कौन सी हैं?', 'मीरा और पतंग। मीरा एक व्यक्ति का नाम है और पतंग एक वस्तु का।'],
      ['“रवि घर आया। रवि ने पानी पिया।” दूसरी बार रवि की जगह क्या लिखेंगे?', 'उसने पानी पिया। यहाँ “उसने” रवि की जगह आया है।'],
      ['“बच्चियाँ मैदान में दौड़ रही हैं।” क्रिया पहचानें।', 'दौड़ रही हैं। इससे पता चलता है कि बच्चियाँ क्या कर रही हैं।']
    ]
  },
  {
    slug:'vocabulary', route:'words', title:'English vocabulary with Hindi meanings',
    description:'Learn everyday English words with Hindi meanings, example sentences and short recall exercises.',
    intro:'A word is easier to remember when you connect it to a familiar action. Read each sentence, guess the meaning and then use the word in a sentence about your own day.',
    examples:[
      ['We borrow books from the library. What does borrow mean?', 'Borrow means उधार लेना. You take something with the intention of returning it.'],
      ['Which word means लौटाना in “Return the book tomorrow”?', 'Return. Here the instruction is to give the book back.'],
      ['Is “lend” the same as “borrow”?', 'Lend means उधार देना. If I lend you my pencil, you borrow it from me.']
    ]
  },
  {
    slug:'mental-maths', route:'math', title:'Mental maths practice',
    description:'Try mental addition, multiplication and percentage questions with step-by-step shortcuts for everyday calculations.',
    intro:'Break a number into friendly parts. Rounding to the nearest ten can help, as long as you undo the extra amount at the end.',
    examples:[
      ['What is 49 + 37?', 'Add 50 to 37 to get 87. Subtract the extra 1. The answer is 86.'],
      ['Calculate 16 × 25 mentally.', 'Four groups of 25 make 100. Sixteen groups make four hundreds, so the answer is 400.'],
      ['What is 15% of 240?', '10% is 24. Half of that gives 5%, or 12. Add them to get 36.']
    ]
  },
  {
    slug:'application-writing',route:'writing',title:'Application writing in English',
    description:'Write a short school leave application with a clear subject, polite request and closing. See an example and correct common mistakes.',
    intro:'Put the request in the subject line. In the body, state the dates and reason briefly. Close with your name and class so the recipient can identify you.',
    examples:[
      ['Which subject gives useful information?', '“Request for leave on 12 August” tells the reader the purpose and date. “Important” alone gives neither.'],
      ['How can I ask for one day of leave?', 'Dear Principal, I have a medical appointment on 12 August. Please grant me leave for that day. I will complete the missed classwork when I return.'],
      ['How should I sign the application?', 'Use a polite closing such as “Yours sincerely,” followed on separate lines by your name, class and roll number.']
    ]
  },
  {
    slug:'general-knowledge',route:'knowledge',title:'General knowledge practice',
    description:'Answer general knowledge questions about geography, everyday science and the environment, with explanations for each answer.',
    intro:'For every fact, try to explain why it is true. Compare two related ideas, such as rotation and revolution, and give an example of each.',
    examples:[
      ['What causes day and night?', 'Earth rotates on its axis. The side facing the Sun experiences daylight.'],
      ['What is the difference between weather and climate?', 'Weather describes conditions at a particular time. Climate describes patterns over many years.'],
      ['What happens when water vapour cools into droplets?', 'Condensation. You can see it on the outside of a cold glass.']
    ]
  },
  {
    slug:'daily-quiz',route:'quiz',title:'Daily quiz practice in English and Hindi',
    description:'Try a mixed quiz on language, reasoning and numbers. Check each explanation before starting the daily quiz.',
    intro:'Answer these sample questions without opening the explanations. When you miss one, write down the rule you needed and try a similar example tomorrow.',
    examples:[
      ['Which is correct, “an hour” or “a hour”?', 'An hour. The first sound is a vowel because the h is silent.'],
      ['“दिन” का विलोम शब्द क्या है?', 'रात। विलोम शब्द का अर्थ मूल शब्द के विपरीत होता है।'],
      ['Find the next number in 3, 6, 12, 24.', '48. Each number is twice the previous one.']
    ]
  },
  {
    slug:'current-affairs',route:'current-affairs',title:'How to study current affairs',
    description:'Practise reading a news report, checking dates and sources, and turning a headline into useful current affairs quiz questions.',
    intro:'Separate the event from the reporting. Write one line each for what happened, where it happened, the date and the source. Check a primary announcement before adding the fact to your notes.',
    examples:[
      ['A report dated 9 May says a bridge opened on 7 May. Which date belongs in your notes?', 'Use 7 May for the opening. Keep 9 May as the publication date.'],
      ['A city proposes a new park. Has the park opened?', 'No. A proposal, approval and opening are three separate events.'],
      ['How do you check a number in a headline?', 'Find the original report and check the unit, time period and comparison group before quoting the figure.']
    ]
  },
  {
    slug:'word-games',route:'games',title:'Word games for English and Hindi learners',
    description:'Play short word challenges to practise spelling, opposites and sentence order. Reveal hints and answers at your own pace.',
    intro:'Choose one challenge and say the answer aloud. After checking it, make your own puzzle by changing a word or scrambling the letters.',
    examples:[
      ['Unscramble R A E L N to make a verb.', 'LEARN. Use all five letters once.'],
      ['Find the opposite of “ऊपर”.', 'नीचे। Try using both words to describe the position of two shelves.'],
      ['Arrange “reads / Tara / books” into a sentence.', 'Tara reads books. The subject comes first, followed by the verb and object.']
    ]
  },
  {
    slug:'revision',route:'revision',title:'How to revise grammar mistakes',
    description:'Learn a simple revision method for wrong answers. Spot the mistake, explain the rule and practise again with a new sentence.',
    intro:'Cover the correct answer before trying the question again. Write the reason for your choice, then change one part of the sentence to check that you understand the rule.',
    examples:[
      ['Correct “She do not sing.”', 'She does not sing. With she, use does and keep the main verb in its base form.'],
      ['Now change the subject to “They”.', 'They do not sing. The auxiliary changes to do.'],
      ['How could you check this rule later?', 'Try “My friends ___ not swim.” The subject is plural, so the missing word is do.']
    ]
  }
];
