begin;
-- Provide a bilingual starter reserve when automated generation is temporarily unavailable.
update public.vocabulary v set example_hi=translations.translation
from (values
 ('observe','फ़ैसला करने से पहले ध्यान दें कि क्या होता है।'),
 ('request','अंतिम तारीख के साथ स्पष्ट अनुरोध लिखें।'),
 ('confirm','कृपया बैठक के समय की पुष्टि करें।'),
 ('compare','दो विश्वसनीय स्रोतों की तुलना करें।'),
 ('evidence','अपने दावे के लिए प्रमाण दें।'),
 ('summarise','मुख्य बात का एक वाक्य में सार लिखें।'),
 ('clarify','योजना को स्पष्ट करने के लिए एक सवाल पूछें।'),
 ('perspective','किसी दूसरे दृष्टिकोण पर विचार करें।'),
 ('implication','इस फ़ैसले का निहितार्थ समझाएँ।'),
 ('counterargument','विरोधी तर्क पर निष्पक्षता से विचार करें।'),
 ('nuance','इस उत्तर में सूक्ष्म अंतर समझना ज़रूरी है।'),
 ('synthesis','दोनों विचारों का समेकन लिखें।')
) translations(word,translation)
where lower(v.en)=translations.word and v.example_hi is null;

insert into public.vocabulary(id,en,hi,example,example_hi,level) values
 ('core-improve','improve','सुधारना','You can improve your reading by practising every day.','आप हर दिन अभ्यास करके अपनी पढ़ने की क्षमता सुधार सकते हैं।','Beginner'),
 ('core-repeat','repeat','दोहराना','Please repeat the last sentence slowly.','कृपया आख़िरी वाक्य धीरे-धीरे दोहराएँ।','Beginner'),
 ('core-choose','choose','चुनना','Choose a topic that interests you.','ऐसा विषय चुनें जिसमें आपकी रुचि हो।','Beginner'),
 ('core-prepare','prepare','तैयारी करना','We prepare our notes before the meeting.','हम बैठक से पहले अपने नोट्स तैयार करते हैं।','Beginner'),
 ('core-share','share','साझा करना','Please share your idea with the group.','कृपया अपने समूह के साथ अपना विचार साझा करें।','Beginner'),
 ('core-avoid','avoid','बचना','Avoid using long sentences in the notice.','सूचना में लंबे वाक्यों के इस्तेमाल से बचें।','Beginner'),
 ('core-explain','explain','समझाना','Can you explain the second step?','क्या आप दूसरा चरण समझा सकते हैं?','Beginner'),
 ('core-collect','collect','इकट्ठा करना','We collect examples before we begin.','हम शुरू करने से पहले उदाहरण इकट्ठा करते हैं।','Beginner'),
 ('core-nearby','nearby','पास में','There is a library nearby.','पास में एक पुस्तकालय है।','Beginner'),
 ('core-schedule','schedule','कार्य-सूची','Check the schedule before booking your ticket.','टिकट बुक करने से पहले समय-सारणी देख लें।','Foundation'),
 ('core-arrange','arrange','व्यवस्था करना','Can you arrange the chairs in a circle?','क्या आप कुर्सियों को गोल घेरे में लगा सकते हैं?','Foundation'),
 ('core-reliable','reliable','भरोसेमंद','Use a reliable map when you travel.','यात्रा करते समय भरोसेमंद नक्शे का इस्तेमाल करें।','Foundation'),
 ('core-adjust','adjust','समायोजित करना','Adjust the volume before the recording begins.','रिकॉर्डिंग शुरू होने से पहले आवाज़ समायोजित करें।','Foundation'),
 ('core-remind','remind','याद दिलाना','Please remind me to send the document tomorrow.','कृपया मुझे कल दस्तावेज़ भेजने की याद दिलाएँ।','Foundation'),
 ('core-resolve','resolve','सुलझाना','We can resolve this problem by checking the figures.','हम आँकड़े जाँचकर इस समस्या को सुलझा सकते हैं।','Intermediate'),
 ('core-concise','concise','संक्षिप्त','Keep the introduction concise and clear.','परिचय को संक्षिप्त और स्पष्ट रखें।','Intermediate'),
 ('core-priority','priority','प्राथमिकता','The safety of the group is our first priority.','समूह की सुरक्षा हमारी पहली प्राथमिकता है।','Intermediate'),
 ('core-interpret','interpret','अर्थ समझना','Read the full sentence before you interpret the phrase.','वाक्यांश का अर्थ समझने से पहले पूरा वाक्य पढ़ें।','Intermediate'),
 ('core-distinguish','distinguish','अंतर पहचानना','Learn to distinguish facts from opinions.','तथ्यों और राय के बीच अंतर पहचानना सीखें।','Advanced'),
 ('core-plausible','plausible','विश्वसनीय लगने वाला','The report offers a plausible explanation for the delay.','रिपोर्ट देरी का एक विश्वसनीय स्पष्टीकरण देती है।','Advanced'),
 ('core-substantiate','substantiate','प्रमाणित करना','The author cites the survey to substantiate the claim.','लेखक दावे को प्रमाणित करने के लिए सर्वेक्षण का हवाला देता है।','Advanced'),
 ('core-reconcile','reconcile','मेल बैठाना','The committee tried to reconcile two different proposals.','समिति ने दो अलग-अलग प्रस्तावों में मेल बैठाने की कोशिश की।','Master'),
 ('core-ambiguous','ambiguous','अस्पष्ट','The instructions are ambiguous about who should sign.','निर्देश यह स्पष्ट नहीं करते कि हस्ताक्षर कौन करे।','Master'),
 ('core-qualify','qualify','सीमा स्पष्ट करना','Qualify the conclusion by explaining where it applies.','निष्कर्ष कहाँ लागू होता है यह बताकर उसकी सीमा स्पष्ट करें।','Master')
on conflict do nothing;
commit;
