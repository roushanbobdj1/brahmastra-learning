begin;
-- Authorable curriculum blueprint. Lessons are draft content until editorial
-- review, and none of these rows marks a level ready.
with segments(first_level,last_level,skills) as (values
(1,25,$j$[
["Common and proper nouns","A common noun names a kind of person, place or thing; a proper noun names a particular one.","The girl visited Delhi.","संज्ञा: व्यक्तिवाचक और जातिवाचक","किसी व्यक्ति, स्थान या वस्तु का नाम संज्ञा है। विशेष नाम व्यक्तिवाचक और सामान्य नाम जातिवाचक है।","बच्चा पटना गया।"],
["Collective and abstract nouns","A collective noun names a group; an abstract noun names a feeling, quality or idea.","The team showed courage.","भाववाचक और समूहवाचक संज्ञा","भाववाचक संज्ञा गुण या भाव बताती है; समूहवाचक संज्ञा समूह का नाम है।","दल ने साहस दिखाया।"],
["Personal and possessive pronouns","Pronouns replace nouns; possessive pronouns show ownership without repeating the noun.","Rina has a bag. It is hers.","सर्वनाम: पुरुषवाचक और अधिकार","सर्वनाम संज्ञा की जगह आता है; अधिकार बताने वाले रूप संबंध दिखाते हैं।","यह मेरी किताब है, वह तुम्हारी है।"],
["Demonstrative and interrogative pronouns","This and that point to one thing; these and those point to more than one. Who and what ask questions.","These are ripe. Who picked them?","संकेतवाचक और प्रश्नवाचक सर्वनाम","यह और वह संकेत करते हैं; कौन और क्या प्रश्न पूछते हैं।","वह कौन है?"],
["Articles a, an, the","Use a or an for one unspecified countable noun, choosing by sound; use the for something specific.","An umbrella; a university; the umbrella on the desk.","लिंग और लिंग परिवर्तन","संज्ञा का पुल्लिंग या स्त्रीलिंग रूप पहचानें; वाक्य में विशेषण और क्रिया का मेल रखें।","छोटा लड़का आया। छोटी लड़की आई।"]
]$j$::jsonb),
(26,50,$j$[
["Action and linking verbs","Action verbs tell what someone does; linking verbs connect the subject to a description.","She runs. She is tired.","क्रिया: सकर्मक और अकर्मक","सकर्मक क्रिया के साथ कर्म होता है; अकर्मक क्रिया को कर्म की जरूरत नहीं होती।","वह पत्र लिखता है। वह सोता है।"],
["Subject-verb agreement","In the simple present, a singular third-person subject usually takes a verb with -s or -es.","The bird flies; the birds fly.","कर्ता और क्रिया का मेल","क्रिया का रूप कर्ता के पुरुष, वचन और लिंग के अनुसार बदल सकता है।","राम खेलता है। लड़कियाँ खेलती हैं।"],
["Adjectives of quality and quantity","Adjectives describe a noun or tell how much or how many.","Three bright lamps; enough water.","विशेषण: गुणवाचक और परिमाणवाचक","गुणवाचक विशेषण गुण बताता है; परिमाणवाचक विशेषण मात्रा बताता है।","मीठा फल; थोड़ा पानी।"],
["Degrees of comparison","Use comparative forms for two and superlative forms for the highest or lowest in a group.","This box is lighter than that one; it is the lightest here.","विशेषण: तुलना और संख्या","विशेषण गुण की तुलना या संख्या बता सकता है।","मोहन से ऊँचा पेड़; तीन किताबें।"],
["Adverbs of manner, time and frequency","Adverbs modify verbs, adjectives or other adverbs and may tell how, when or how often.","She often reads quietly.","क्रिया विशेषण: रीति, काल, स्थान","क्रिया विशेषण क्रिया के होने का ढंग, समय या स्थान बताता है।","वह धीरे बोलता है और कल आएगा।"]
]$j$::jsonb),
(51,75,$j$[
["Simple present","Use the simple present for habits and general facts; use do/does in questions.","Does he walk to school?","वर्तमान काल","वर्तमान काल अभी होने वाले काम, आदत या स्थिति को बताता है।","वह रोज विद्यालय जाता है।"],
["Simple past and future","Use past forms for completed events and will for predictions or future decisions.","She wrote yesterday; she will call tomorrow.","भूतकाल और भविष्यत् काल","बीते काम का भूतकाल और आगे होने वाले काम का भविष्यत् काल होता है।","वह कल आया था और कल जाएगा।"],
["Present and past continuous","Use a form of be plus -ing for an action in progress at the stated time.","They were reading at six.","वचन: एकवचन और बहुवचन","एकवचन एक वस्तु या व्यक्ति और बहुवचन एक से अधिक बताता है।","लड़की पढ़ती है। लड़कियाँ पढ़ती हैं।"],
["Prepositions of time","Use at for a time point, on for days or dates, and in for longer periods.","At noon, on Monday, in July.","कारक: कर्ता, कर्म, करण","कारक संज्ञा या सर्वनाम का क्रिया से संबंध बताता है; ने, को और से उपयोगी चिह्न हैं।","सीमा ने कलम से पत्र लिखा।"],
["Prepositions of place and movement","Distinguish location from direction: in is location, into is movement entering a space.","The cat is in the room; it ran into the room.","कारक: संप्रदान, अपादान, संबंध, अधिकरण","के लिए, से, का/की/के और में/पर संबंध का अर्थ बदलते हैं।","माँ ने बच्चे के लिए फल थैले में रखे।"]
]$j$::jsonb),
(76,100,$j$[
["Subject, verb and object","A basic English statement places the subject before the verb and the object after a transitive verb.","The teacher explained the rule.","वाक्य के अंग","उद्देश्य बताता है किसके बारे में बात है; विधेय उसके बारे में कुछ बताता है।","किसान खेत में काम करता है।"],
["Questions and negatives","Use the appropriate auxiliary before the subject in questions; place not after the auxiliary.","Did she finish? She did not finish.","वाक्य के प्रकार","प्रश्नवाचक वाक्य प्रश्न पूछता है; निषेधवाचक वाक्य किसी बात का निषेध करता है।","क्या तुम तैयार हो? मैं तैयार नहीं हूँ।"],
["Word order and modifiers","Place a modifier close to the word it describes to avoid ambiguity.","Only Mira answered the first question.","शब्द क्रम और पद संबंध","अर्थ स्पष्ट रखने के लिए वाक्य में पदों का स्वाभाविक क्रम और संबंध रखें।","राम ने सुबह पुस्तक पढ़ी।"],
["Punctuation and sentence boundaries","A complete sentence needs its subject and finite verb; punctuation separates ideas.","It rained. We stayed indoors.","विराम चिह्न और वाक्य शुद्धि","पूर्ण विराम, प्रश्नवाचक चिह्न और अल्पविराम अर्थ स्पष्ट करते हैं।","तुम कहाँ जा रहे हो?"],
["Integrated basic grammar revision","Check noun and pronoun reference, verb agreement, tense, articles and word order together.","The boys found an old map and showed it to us.","समेकित वाक्य शुद्धि","वाक्य में लिंग, वचन, कारक, काल और शब्द क्रम का मेल जाँचें।","बच्चों ने मैदान में खेला।"]
]$j$::jsonb),
(101,200,$j$[
["Present tense contrasts","Distinguish habits from actions in progress.","I read every day; I am reading now.","स्वर संधि: दीर्घ","समान स्वर मिलने पर उनका दीर्घ रूप हो सकता है।","विद्या + आलय = विद्यालय।"],
["Present perfect and continuous","Use present perfect for a result connected to now, and perfect continuous for duration.","She has finished; she has been studying for two hours.","स्वर संधि: गुण","अ या आ के बाद इ/ई या उ/ऊ आने पर गुण संधि के रूप बनते हैं।","देव + इंद्र = देवेंद्र।"],
["Past tense contrasts","Use past perfect for an earlier completed event relative to another past event.","The train had left before we arrived.","स्वर संधि: वृद्धि और यण","स्वरों के मेल में वृद्धि या यण परिवर्तन नियम के अनुसार होता है।","महा + औषधि = महौषधि।"],
["Future tense contrasts","Future continuous describes an ongoing future action; future perfect describes completion by a future point.","By eight I will have finished.","व्यंजन संधि","व्यंजनों के मेल से ध्वनि में नियमबद्ध परिवर्तन होता है।","सत् + जन = सज्जन।"],
["Time markers and sequence","Choose tense using the event order and time reference rather than a single signal word.","When I reached home, dinner was cooking.","विसर्ग संधि","विसर्ग के बाद आने वाली ध्वनि के अनुसार विसर्ग का रूप बदल सकता है।","मनः + हर = मनोहर।"],
["Ability, permission and obligation","Can expresses ability or permission; must expresses strong obligation; should gives advice.","You can leave, but you must submit the form first.","समास: अव्ययीभाव और तत्पुरुष","समास में पद मिलकर संक्षिप्त पद बनाते हैं; विग्रह से संबंध पहचानें।","यथाशक्ति = शक्ति के अनुसार।"],
["Possibility and deduction","May or might express possibility; must may express a strong inference in context.","She might be late; she must be busy.","समास: कर्मधारय और द्विगु","कर्मधारय में विशेषण-विशेष्य संबंध; द्विगु में संख्यावाचक पूर्वपद होता है।","नीलकमल = नीला कमल।"],
["Coordinating conjunctions","And adds, but contrasts, or offers a choice, and so shows result.","It was cold, but we walked.","समास: द्वंद्व और बहुव्रीहि","द्वंद्व में दोनों पद प्रधान; बहुव्रीहि किसी तीसरे अर्थ की ओर संकेत करता है।","माता-पिता = माता और पिता।"],
["Subordinating conjunctions","Because gives reason, although concession, and if a condition.","Although it was raining, we left.","उपसर्ग","मूल शब्द के पहले जुड़कर अर्थ बदलने वाला अंश उपसर्ग है।","अ + न्याय = अन्याय।"],
["Mixed tense and connective editing","Check sequence, modality and logical relationships throughout a passage.","If she arrives early, we can begin.","प्रत्यय","मूल शब्द के अंत में जुड़कर नया रूप बनाने वाला अंश प्रत्यय है।","मित्र + ता = मित्रता।"]
]$j$::jsonb),
(201,300,$j$[
["Active and passive voice","Move the active object to the passive subject and use be plus the past participle.","The team wrote the report. The report was written by the team.","कर्तृवाच्य और कर्मवाच्य","कर्तृवाच्य में कर्ता, कर्मवाच्य में कर्म प्रधान होता है।","राम ने पत्र लिखा। पत्र राम द्वारा लिखा गया।"],
["Passive voice across tenses","Keep tense and aspect when changing active to passive.","They are repairing the road. The road is being repaired.","भाववाच्य","भाववाच्य में क्रिया के भाव पर जोर होता है।","मुझसे चला नहीं जाता।"],
["Passive voice with modals","Use modal plus be plus past participle in the passive.","They must check the file. The file must be checked.","वाच्य परिवर्तन","अर्थ और काल सुरक्षित रखते हुए वाच्य बदलें।","बच्चे ने चित्र बनाया। चित्र बच्चे द्वारा बनाया गया।"],
["Reported statements","Reported speech changes pronouns and sometimes tense depending on reporting context.","She said, ‘I am ready.’ She said that she was ready.","मुहावरे: संदर्भ में अर्थ","मुहावरे का अर्थ शब्दों के सीधे अर्थ से अलग हो सकता है।","आँखों का तारा यानी बहुत प्रिय।"],
["Reported questions","Reported questions use statement word order after if/whether or a question word.","He asked where I lived.","मुहावरे: क्रिया और भाव","प्रसंग से मुहावरे का सही भाव और क्रिया रूप चुनें।","हाथ बँटाना यानी सहायता करना।"],
["Reported commands and requests","Reporting a request or command often uses tell/ask plus object plus infinitive.","She asked me to wait.","मुहावरे: सही प्रयोग","मुहावरे को ऐसे वाक्य में रखें जहाँ उसका भाव स्वाभाविक लगे।","कठिनाई में उसने हिम्मत नहीं हारी।"],
["Noun clauses","A noun clause acts as a subject, object or complement.","What she said surprised me.","पर्यायवाची: सामान्य शब्द","पर्यायवाची शब्दों के अर्थ मिलते हैं, पर प्रयोग संदर्भ के अनुसार बदल सकता है।","सूर्य, रवि, दिनकर।"],
["Relative clauses","A relative clause describes a noun; use who for people and which for things.","The book that you lent me is useful.","पर्यायवाची: शैली और प्रसंग","औपचारिक और सामान्य शब्दों का अर्थ समान होते हुए शैली अलग हो सकती है।","जल और पानी।"],
["Adverbial clauses","Adverbial clauses express time, reason, condition or contrast.","We waited until the rain stopped.","पर्यायवाची: सूक्ष्म अर्थ","समानार्थी शब्दों का चयन भाव और उद्देश्य के अनुसार करें।","आनंद और प्रसन्नता।"],
["Voice, narration and clause integration","Preserve the original meaning while restructuring a sentence.","She said that the form had been signed.","समेकित वाच्य और शब्द चयन","वाच्य परिवर्तन, मुहावरे और पर्यायवाची का प्रयोग अर्थ के अनुसार करें।","प्रयास रंग लाया यानी प्रयास सफल हुआ।"]
]$j$::jsonb),
(301,400,$j$[
["Agreement in complex subjects","Identify the head noun, not the nearest noun, when choosing a verb.","The list of items is ready.","उपमा अलंकार","जहाँ उपमेय और उपमान की स्पष्ट समानता दिखाई जाए वहाँ उपमा है।","मुख चाँद-सा है।"],
["Pronoun reference and consistency","A pronoun needs a clear antecedent and compatible person and number.","The nurse gave the patient her own chart.","रूपक अलंकार","रूपक में उपमेय पर उपमान का सीधा आरोप होता है।","जीवन एक यात्रा है।"],
["Parallel structure","Items in a coordinated series should have matching grammatical form.","She likes reading, writing and drawing.","अनुप्रास और यमक","अनुप्रास में वर्ण की आवृत्ति; यमक में समान शब्द के अलग अर्थ होते हैं।","चारु चंद्र की चंचल किरणें।"],
["Modifiers and ambiguity","A participial modifier must clearly attach to the actor performing its action.","Walking home, I saw a rainbow.","उत्प्रेक्षा और अतिशयोक्ति","उत्प्रेक्षा में संभावना की कल्पना; अतिशयोक्ति में बढ़ा-चढ़ाकर वर्णन होता है।","मानो आकाश धरती से बातें कर रहा हो।"],
["Conditionals and counterfactuals","Choose conditional forms by whether the condition is real, hypothetical or contrary to fact.","If I had known, I would have helped.","रस: शृंगार और हास्य","काव्य में प्रेम या हास का स्थायी भाव क्रमशः शृंगार और हास्य रस बनता है।","हँसी से सभा गूँज उठी।"],
["Participles and infinitives","Non-finite verb forms function as modifiers or complements without showing tense themselves.","To finish early, she revised the plan.","रस: करुण, वीर और रौद्र","शोक, उत्साह और क्रोध से क्रमशः करुण, वीर और रौद्र रस प्रकट हो सकते हैं।","वीर ने संकट में साहस दिखाया।"],
["Transitions and coherence","Connect ideas with transitions that express their actual relationship.","The route was longer; nevertheless, we arrived first.","रस: भयानक, बीभत्स, अद्भुत, शांत","भय, घृणा, विस्मय और निर्वेद अलग-अलग रसों की पहचान में सहायक हैं।","अद्भुत दृश्य देखकर वह चकित रह गया।"],
["Editing tense and register","Maintain consistent tense unless the time perspective changes; match the intended level of formality.","The study found a trend; further research is needed.","तत्सम, तद्भव और देशज","शब्दों का स्रोत और ऐतिहासिक रूप उनकी श्रेणी पहचानने में मदद करते हैं।","अग्नि तत्सम, आग तद्भव।"],
["Punctuation for complex sentences","Use punctuation to clarify clause relationships, lists and interruptions.","The data were incomplete; therefore, we repeated the test.","शब्द और वाक्य शुद्धि","वर्तनी, अनावश्यक पद, कारक और क्रिया के मेल की त्रुटियाँ सुधारें।","मेरे को की जगह मुझे लिखें।"],
["Advanced passage editing","Revise grammar, precision, coherence and register without changing the intended meaning.","The revised proposal addresses the original concern clearly.","समेकित उन्नत व्याकरण","अलंकार, रस, शब्द चयन और वाक्य शुद्धि को प्रसंग के साथ जाँचें।","संदर्भ के अनुसार काव्य और गद्य की भाषा बदलती है।"]
]$j$::jsonb),
(401,500,$j$[
["Professional tone and requests","Choose clear, polite language that states the action and relevant deadline.","Could you send the revised file by Friday?","औपचारिक हिंदी और शिष्टाचार","औपचारिक अनुरोध में स्पष्ट उद्देश्य, विनम्र भाषा और सही समय सीमा रखें।","कृपया शुक्रवार तक संशोधित प्रपत्र भेजें।"],
["Concise workplace communication","Remove redundant wording while preserving all necessary information.","Please reply by noon.","कार्यालयी शब्दावली","कार्यालयी पत्राचार में प्रचलित शब्द चुनें और अनावश्यक कठिन भाषा से बचें।","अनुमोदन, सूचना, प्रेषण।"],
["Reading for inference","Infer only what the passage supports; distinguish explicit facts from implications.","The lights were off and the door locked; the office appeared closed.","अपठित गद्यांश: निष्कर्ष","गद्यांश के तथ्यों से समर्थित निष्कर्ष निकालें; बाहर का अनुमान न जोड़ें।","पाठ में दिए कारणों से निष्कर्ष चुनें।"],
["Vocabulary in context","Use surrounding clues to determine the intended sense of a word.","A brief report is short, not a legal document.","शब्दार्थ: प्रसंग और अनेकार्थी शब्द","एक ही शब्द का अर्थ उपयोग और प्रसंग से बदल सकता है।","कल का अर्थ बीता या आने वाला दिन हो सकता है।"],
["Competitive error spotting","Check agreement, tense, pronouns, modifiers, idiom and parallelism systematically.","Neither of the answers is correct.","प्रतियोगी व्याकरण: अशुद्धि पहचान","लिंग, वचन, कारक, वर्तनी और मुहावरों की त्रुटियाँ क्रम से जाँचें।","प्रत्येक विद्यार्थी उपस्थित था।"],
["Competitive sentence completion","Choose the completion supported by grammar and logical contrast or cause.","Despite the delay, the team met its deadline.","रिक्त स्थान और उचित पद","वाक्य का अर्थ और व्याकरण दोनों देखकर उपयुक्त पद भरें।","वर्षा के बावजूद यात्रा जारी रही।"],
["Paraphrase and transformation","Change sentence structure or wording while retaining meaning and emphasis.","The task is too difficult to finish today. It cannot be finished today because it is very difficult.","वाक्य रूपांतरण","वाक्य का प्रकार या संरचना बदलते हुए मूल अर्थ सुरक्षित रखें।","परिश्रम करो ताकि सफलता मिले।"],
["Paragraph organization","Identify topic sentences, supporting details and logical concluding sentences.","Begin with the main finding, then give evidence.","अनुच्छेद क्रम और सार","मुख्य विचार, सहायक विवरण और निष्कर्ष को तार्किक क्रम में रखें।","पहले विषय, फिर कारण और अंत में निष्कर्ष।"],
["Precise vocabulary and register","Select terms whose connotation and formality fit the audience.","The results suggest a link; they do not prove causation.","प्रतियोगी शब्द चयन","पर्याय, विलोम और उचित शब्दावली का चुनाव शैली और अर्थ के अनुसार करें।","संभावना और निश्चितता के अर्थ अलग हैं।"],
["Integrated professional language proficiency","Combine accurate grammar, interpretation and precise communication under varied conditions.","The evidence supports revising the policy, although further analysis is needed.","समेकित भाषा दक्षता","व्याकरण, शब्दावली, बोध और औपचारिक संप्रेषण का संयुक्त अभ्यास करें।","उपलब्ध प्रमाण के आधार पर संतुलित निष्कर्ष लिखें।"]
]$j$::jsonb)),
levels as (
 select n,first_level,last_level,skills,jsonb_array_length(skills) k,
 ((n-first_level)*jsonb_array_length(skills)/(last_level-first_level+1)) idx
 from segments cross join lateral generate_series(first_level,last_level) n
), lessons as (
 select *,skills->idx skill,(n-first_level)%( (last_level-first_level+1)/k )+1 phase,
 (last_level-first_level+1)/k phases
 from levels
), metadata as (
 select n,jsonb_build_object(
  'rangeStart',first_level,'rangeEnd',last_level,'difficulty',n,
  'reviewFrom',case when n%100=0 then n-99 when n%10=0 then n-9 else n end,
  'reviewThrough',n,'en',jsonb_build_object('topic',skill->>0,'rule',skill->>1,'example',skill->>2,
   'objective', (array['Identify the target feature in familiar short examples.','Distinguish it from nearby alternatives.','Apply the rule in a clear sentence.','Correct a plausible error and explain the choice.','Transfer the rule to an unfamiliar context.','Apply the rule in a longer sentence with competing cues.','Compare closely related forms and justify the meaning.','Edit a short paragraph for this feature.','Interpret the feature in a multi-sentence passage.','Produce and revise a constrained sentence with this feature.'])[phase]),
  'hi',jsonb_build_object('topic',skill->>3,'rule',skill->>4,'example',skill->>5,
   'objective',(array['परिचित छोटे उदाहरणों में नियम पहचानें।','मिलते-जुलते रूपों से अंतर करें।','स्पष्ट वाक्य में नियम लागू करें।','सामान्य त्रुटि सुधारें और कारण बताएं।','नए प्रसंग में नियम लागू करें।','लंबे वाक्य में नियम और दूसरे संकेतों को पहचानें।','मिलते-जुलते रूपों के अर्थ की तुलना करें।','छोटे अनुच्छेद में इस नियम की त्रुटि सुधारें।','कई वाक्यों वाले गद्यांश में नियम समझें।','दिए निर्देश के अनुसार वाक्य बनाकर सुधारें।'])[phase]),
  'complexity',jsonb_build_object('withinTopic',phase,'topicStages',phases,'global',n)) curriculum
 from lessons
)
update learning_private.level_catalog c set curriculum=m.curriculum from metadata m where c.level_number=m.n;
commit;
