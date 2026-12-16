-- Curated template-level review of the most frequent Advanced/Master tasks.
-- Every single question preserves the original curriculum day, language and skill.
-- Context-specific authored variants replace one source row each; old IDs and answers remain.
begin;
create temporary table quality_family_recipe(language text,source text,task text,prompt text,options jsonb,explanation text,revision text,note text,primary key(language,source,task)) on commit drop;
insert into quality_family_recipe values
('hi','hi-m5/2','Fair comparison for two venues.','{e} के लिए {p} दो स्थलों में से एक चुनना चाहते हैं। कौन-सी तुलना निष्पक्ष निर्णय लेने में मदद करेगी?','["दोनों स्थलों की पहुँच, खर्च और क्षमता को समान आधार पर परखें।","पहले स्थल की क्षमता और दूसरे स्थल की सजावट की ही तुलना करें।","केवल पसंदीदा स्थल का खर्च देखें।","पहले निर्णय लें, फिर उसके समर्थन में मापदंड चुनें।"]'::jsonb,'निष्पक्ष तुलना में दोनों स्थलों के लिए एक ही मापदंड और समान जानकारी उपयोग होती है।','तुलना में समान आधार रखें।','दो योजनाओं को उनके समय, खर्च और उपयोगिता जैसे समान मापदंडों पर परखें।'),
('en','en-m5/2','Choose the fair comparison method.','{p} must choose between two venues for {e}. Which approach gives a fair basis for the decision?','["Compare both venues on access, cost and capacity.","Assess capacity at one venue and decoration at the other.","Check only the preferred venue''s cost.","Choose a venue first, then invent criteria to support it."]'::jsonb,'A fair comparison applies the same relevant criteria to both venues instead of favouring one.','Use consistent criteria for alternatives.','For two transport plans, compare both on travel time, cost and reliability.'),
('en','en-m3/2','One team needs equipment, both need quiet practice.','Two groups preparing for {e} need quiet rehearsal time; one also needs a projector. Which sentence identifies their shared need?','["Both groups need uninterrupted rehearsal time.","Both groups need exclusive use of the projector.","Only the projector team needs to practise.","The two groups need identical equipment."]'::jsonb,'Quiet rehearsal time is the need common to both groups; the projector is required by only one.','Separate shared interests from individual demands.','Two groups may need the same meeting time while requiring different equipment.'),
('en','en-m2/1','Objection: one week is too short to measure sustained use.','{p} objects that a one-week trial of {e} cannot show whether people return over months. Which restatement is fair?','["One week may not reveal whether people continue using the service over time.","The objection is that all short trials are worthless.","The critic believes nobody will ever return.","The objection concerns the cost of running the trial."]'::jsonb,'The objection concerns the duration needed to assess sustained use, not the value of every trial.','Restate the argument without exaggerating it.','If a critic questions a small sample, describe that limitation rather than assuming hostility.'),
('en','en-m5/1','Choose a precise brief objective.','{p} must decide on a venue for {e} by 9 a.m. Which brief objective states the decision, decision-maker and deadline?','["Help {p} choose a suitable venue by 9 a.m.","Describe possible venues without making a decision.","Prepare a venue comparison for an unspecified audience next month.","Record every discussion before deciding who will choose."]'::jsonb,'The first objective names the person, the exact decision and the time by which it is needed.','Make the outcome and deadline explicit.','A useful brief says who must choose a supplier and by when.'),
('en','en-a5/2','Trial suggests faster registration, not proof for everyone.','During one trial of {e}, registration appeared faster. Which sentence reports the result without overstating the evidence?','["In this trial, registration appeared faster.","Registration will now always be faster for every participant.","The trial establishes that the new method is the only effective one.","Registration speed has improved permanently across all events."]'::jsonb,'In this trial limits the claim to the observation; appeared reflects uncertainty rather than claiming universal proof.','Match certainty to the evidence.','A single survey may suggest a trend without establishing that it applies to everyone.'),
('hi','hi-m4/3','Explain capacity reached to participants.','{e} के लिए पंजीकरण की सभी जगहें भर चुकी हैं। प्रतिभागियों को इसकी स्पष्ट सूचना कौन-सा वाक्य देता है?','["इस कार्यक्रम के पंजीकरण में अब कोई स्थान खाली नहीं है।","कार्यक्रम के कमरे में कुछ उपकरण रखे हुए हैं।","पंजीकरण की अधिकतम संख्या पर बाद में विचार किया जाएगा।","सभी प्रतिभागियों को बिना पंजीकरण के आने की अनुमति है।"]'::jsonb,'स्थान खाली न होने की सूचना अधिकतम क्षमता पूरी होने का व्यावहारिक परिणाम स्पष्ट करती है।','तकनीकी स्थिति का सरल परिणाम बताएँ।','यदि समय-सीमा समाप्त हो गई हो तो केवल नियम का नाम बताने के बजाय अगला संभव कदम स्पष्ट करें।'),
('hi','hi-m2/4','Which proposed criterion can be checked?','{e} के परीक्षण में पहले पहुँच की समस्याएँ सुधारनी हैं। दोबारा उपयोग की जाँच के लिए पहले से तय कौन-सा मापदंड उचित है?','["पहुँच की समस्याएँ दूर करके चार सप्ताह बाद दोबारा उपयोग करने वालों की संख्या मापें।","परिणाम देखकर उस संख्या को सफलता मानें जो सबसे अच्छी लगे।","केवल पहली बार आने वाले लोगों को गिनें और निरंतर उपयोग घोषित करें।","चार सप्ताह बाद केवल आयोजक की राय देखकर सफलता तय करें।"]'::jsonb,'पहुँच सुधारने की शर्त और चार सप्ताह का मापने योग्य परिणाम पहले से तय है, इसलिए जाँच संभव है।','मापदंड और समीक्षा का समय पहले तय करें।','किसी बदलाव के लिए पहले ही मापने योग्य सफलता-संकेत और उसकी समीक्षा की तारीख लिखें।'),
('hi','hi-m2/5','Choose the balanced close.','{e} के छोटे परीक्षण से पहुँच की कठिनाइयाँ पता चलीं, लेकिन लंबे समय का उपयोग सिद्ध नहीं हुआ। कौन-सा निष्कर्ष संतुलित है?','["पहले पहुँच सुधारें, फिर लंबे परीक्षण में दोबारा उपयोग मापें।","पहुँच की कठिनाइयाँ मिली हैं, इसलिए निरंतर उपयोग सिद्ध हो गया।","परीक्षण लंबा करें लेकिन ज्ञात पहुँच समस्याओं को अनदेखा रखें।","केवल पहली बार की उपस्थिति के आधार पर अंतिम निष्कर्ष निकालें।"]'::jsonb,'यह निष्कर्ष मिली जानकारी और उसकी सीमा दोनों मानकर अगले परीक्षण का उपयोगी कदम बताता है।','सीमित निष्कर्ष के बाद अगला कदम दें।','छोटी सर्वेक्षण रिपोर्ट से मिली समस्या ठीक करके बड़े नमूने में परिणाम दोबारा जाँचा जा सकता है।'),
('en','en-m4/3','Explain capacity reached to attendees.','Registration for {e} has reached the maximum number of participants. Which notice makes the consequence clear?','["No more registration places are available for this event.","The room contains equipment, so registration may continue.","Capacity is a technical matter that will not affect admission.","The maximum number will be decided after more people register."]'::jsonb,'No more places tells attendees the practical consequence of the registration limit.','Explain a technical term through its consequence.','When applications close, state whether additional submissions can be accepted.'),
('en','en-m2/3','A first test aims to find access problems, not prove adoption.','A short trial of {e} is designed to uncover access problems. Which statement accurately describes its purpose?','["The trial aims to identify barriers that prevent people from taking part.","The trial establishes how many people will return over the next year.","Its purpose is to prove that every participant prefers the service.","It measures sustained adoption without examining access."]'::jsonb,'The trial is diagnostic: it identifies obstacles, rather than establishing repeat use over time.','Distinguish a diagnostic trial from a long-term evaluation.','Testing a booking form may reveal confusing steps without proving future demand.'),
('en','en-m2/4','Choose a decision criterion before the trial starts.','For {e}, access issues must be resolved before measuring repeat use. Which decision criterion can be specified in advance?','["After fixing access issues, count repeat users at the four-week review.","After seeing the results, pick the most favourable measure.","Count first-time registrations and call them repeat use.","Judge success by the organiser''s impression alone."]'::jsonb,'A fixed review point and observable repeat use make the criterion testable before results are known.','Set a measurable criterion before testing.','Decide a response-time target before comparing service improvements.'),
('en','en-m2/5','Choose the useful closing after a concession.','The short trial of {e} reveals access barriers but cannot establish sustained use. Which closing acknowledges both points and proposes a next step?','["Fix access first, then measure repeat participation in a longer trial.","Extend the trial without addressing the known barriers.","Declare sustained use proven by the first week''s results.","End the evaluation because the early data are limited."]'::jsonb,'The closing accepts what was learned, respects the limitation and sets out the next practical action.','Acknowledge a limitation before recommending an action.','Use early feedback to improve a form, then test the revised form with more people.'),
('hi','hi-m2/1','One-week trial may miss repeat use.','{e} का परीक्षण केवल एक सप्ताह चला। आपत्ति है कि इससे लोगों के लंबे समय तक लौटने का पता नहीं चलता। कौन-सा कथन आपत्ति को निष्पक्ष ढंग से दोहराता है?','["एक सप्ताह से यह तय नहीं होता कि लोग लंबे समय तक लौटेंगे या नहीं।","आपत्तिकर्ता मानता है कि सभी छोटे परीक्षण बेकार हैं।","आपत्तिकर्ता कहता है कि कोई भी कभी वापस नहीं आएगा।","आपत्ति यह है कि परीक्षण का खर्च अधिक था।"]'::jsonb,'आपत्ति केवल निरंतर उपयोग को मापने के लिए समय की कमी पर है, परीक्षण के सभी लाभों पर नहीं।','आपत्ति की वास्तविक बात बिना बढ़ाए दोहराएँ।','यदि कोई छोटा नमूना होने की आपत्ति करे तो उसी सीमा का उल्लेख करें, उसके इरादे का अनुमान न लगाएँ।'),
('en','en-m5/3','One venue is accessible, but availability is pending.','For {e}, one venue meets the accessibility needs, but its booking is not confirmed. Which recommendation is accurate?','["Recommend the accessible venue, subject to booking confirmation.","Announce that the accessible venue is already booked.","Choose a different venue solely because its booking is easier.","Recommend the venue without mentioning the unresolved booking."]'::jsonb,'Subject to booking confirmation distinguishes a preferred option from a confirmed arrangement.','State the condition attached to a recommendation.','An affordable supplier can be recommended subject to checking availability.'),
('hi','hi-m3/2','Both need quiet rehearsal, one needs projector.','{e} के लिए दो समूहों को शांत अभ्यास का समय चाहिए, लेकिन केवल एक समूह को प्रोजेक्टर चाहिए। दोनों की साझा आवश्यकता कौन-सी है?','["दोनों समूहों को बिना व्यवधान के अभ्यास का समय चाहिए।","दोनों समूहों को प्रोजेक्टर का विशेष उपयोग चाहिए।","केवल प्रोजेक्टर वाले समूह को अभ्यास करना है।","दोनों को हर प्रकार का एक जैसा उपकरण चाहिए।"]'::jsonb,'शांत अभ्यास का समय दोनों समूहों की आवश्यकता है, जबकि प्रोजेक्टर एक समूह की अलग जरूरत है।','साझा आवश्यकता और अलग माँग में अंतर करें।','दो टीमों को एक साझा बैठक का समय चाहिए हो सकता है, जबकि उनके उपकरण अलग हों।'),
('hi','hi-m2/3','Short trial discovers access problems.','{e} का छोटा परीक्षण पहुँच से जुड़ी समस्याएँ खोजने के लिए किया जा रहा है। उसका सही उद्देश्य कौन-सा है?','["भागीदारी में आने वाली पहुँच की बाधाओं की पहचान करना।","यह प्रमाणित करना कि अगले वर्ष सभी लोग फिर लौटेंगे।","सभी लोगों की स्थायी पसंद का अंतिम निर्णय करना।","पहुँच की समस्याएँ देखे बिना निरंतर उपयोग मापना।"]'::jsonb,'इस छोटे परीक्षण का उद्देश्य बाधाएँ ढूँढ़ना है; लंबे समय तक उपयोग का प्रमाण अलग जाँच से मिलेगा।','समस्या खोजने और दीर्घकालिक परिणाम मापने में अंतर करें।','आवेदन-पत्र का परीक्षण कठिन चरण खोज सकता है, लेकिन भविष्य की माँग अपने आप सिद्ध नहीं करता।'),
('hi','hi-m4/4','Date confirmed; room pending.','{e} की तारीख 10 जून तय है, लेकिन कमरे की पुष्टि बाकी है। कौन-सी सूचना दोनों बातों को सही निश्चितता के साथ बताती है?','["कार्यक्रम 10 जून को होगा। कमरे की सूचना पुष्टि के बाद दी जाएगी।","कार्यक्रम 10 जून को मुख्य सभागार में निश्चित है।","कमरे की पुष्टि न होने से 10 जून की तारीख भी निश्चित नहीं है।","कार्यक्रम की तारीख और कमरा दोनों तय हो चुके हैं।"]'::jsonb,'तारीख निश्चित है और कमरे की जानकारी बाकी है; सही सूचना इन दोनों की स्थिति अलग रखती है।','निश्चित और अनिश्चित जानकारी अलग बताएं।','समय तय हो पर वक्ता की पुष्टि बाकी हो तो दोनों स्थितियाँ अलग-अलग लिखें।'),
('hi','hi-a5/2','One trial suggests faster entry.','{e} के एक परीक्षण में प्रवेश पहले से तेज़ लगा। कौन-सा वाक्य प्रमाण की सीमा बनाए रखता है?','["इस परीक्षण में प्रवेश पहले से तेज़ होता दिखाई दिया।","अब हर कार्यक्रम में प्रवेश हमेशा तेज़ होगा।","नए तरीके से सभी की प्रवेश संबंधी समस्याएँ पूरी तरह समाप्त हो गईं।","एक परीक्षण ने हर परिस्थिति में तेज़ प्रवेश सिद्ध कर दिया।"]'::jsonb,'इस परीक्षण में और दिखाई दिया जैसे शब्द परिणाम की सीमा और अनिश्चितता दोनों स्पष्ट रखते हैं।','देखे गए परिणाम से बड़ा दावा न करें।','एक कक्षा के अनुभव से पूरी संस्था के बारे में अंतिम निष्कर्ष नहीं निकाला जा सकता।'),
('en','en-m3/5','Choose a clear written agreement.','For {e}, {p} uses the room until 9:30 and another team takes over then; both confirm today. Which written agreement preserves these details?','["{p} uses the room until 9:30; the second team takes over then. Both confirm today.","The teams will share the room at some unspecified time.","{p} uses the room for the whole day; the second team may ask later.","The second team takes over at 9:30, but no confirmation is needed."]'::jsonb,'The agreement gives the person, handover time and confirmation responsibility without changing the decision.','Record who does what and when.','A written handover should include the outgoing person, incoming person and time.'),
('hi','hi-m5/3','Accessible room is preferred, booking pending.','{e} के लिए एक स्थान पहुँच की जरूरतें पूरी करता है, लेकिन उसकी बुकिंग निश्चित नहीं है। कौन-सी सिफारिश सही है?','["पहुँच-सुलभ स्थान की सिफारिश करें, बुकिंग की पुष्टि की शर्त के साथ।","स्थान को अभी से पक्का घोषित कर दें।","बुकिंग की आसानी देखकर बिना पहुँच जाँचे दूसरा स्थान चुनें।","सिफारिश में लंबित बुकिंग का उल्लेख न करें।"]'::jsonb,'सिफारिश और बुकिंग की पुष्टि अलग हैं; सही वाक्य पसंदीदा स्थान के साथ लंबित शर्त बताता है।','सिफारिश के साथ जरूरी शर्त स्पष्ट रखें।','सस्ता आपूर्तिकर्ता उपलब्धता की पुष्टि के बाद चुना जा सकता है।'),
('en','en-m3/1','Two teams want the same room. Ask about the underlying need.','Two teams want the same room for {e}. Which question helps {p} discover the other team''s underlying need?','["What do you need the room for?","Can you admit our team deserves it more?","Why don''t you give up the room immediately?","Can we assume you need it for exactly the same reason as us?"]'::jsonb,'Asking the purpose reveals the interest behind the request instead of assuming or arguing over the position.','Ask why a request matters before negotiating.','When two people want the same schedule, ask what each needs to accomplish.'),
('en','en-m4/4','Date fixed, room not confirmed. Choose appropriate update.','The date of {e} is fixed for 10 June, but the room has not been confirmed. Which update preserves that distinction?','["The event will take place on 10 June. We will confirm the room later.","The event will take place in the main auditorium on 10 June.","The date is now uncertain because the room is pending.","Both the date and room have been confirmed."]'::jsonb,'The date is established while the room is pending; the update communicates both accurately.','Separate confirmed facts from pending details.','A start time may be fixed even while a speaker''s attendance is unconfirmed.'),
('hi','hi-m1/3','Room confirmed, attendance uncertain.','{e} का कमरा तय है, लेकिन पिछले सप्ताह से अधिक लोगों के आने का केवल अनुमान है। सही संदेश कौन-सा है?','["कमरे की पुष्टि हो चुकी है। इस बार उपस्थिति अधिक हो सकती है।","कमरा शायद तय है और उपस्थिति निश्चित रूप से अधिक होगी।","कमरा तय होने से अधिक उपस्थिति भी सिद्ध हो गई है।","कमरे और उपस्थिति दोनों की पुष्टि अभी बाकी है।"]'::jsonb,'कमरे का तय होना तथ्य है; हो सकती है उपस्थिति के अनुमान को तथ्य से अलग रखता है।','अनुमान को उचित संभावना-सूचक भाषा में लिखें।','बजट तय हो सकता है, जबकि अंतिम खर्च का केवल अनुमान हो।'),
('hi','hi-m3/4','Shared room unavailable.','{e} के अभ्यास के लिए साझा कमरा उपलब्ध नहीं है। दोनों समूहों को अभ्यास जारी रखना है। कौन-सा वैकल्पिक प्रस्ताव उनकी जरूरत बनाए रखता है?','["दो छोटे उपलब्ध कमरों में अलग-अलग अभ्यास की व्यवस्था करें।","केवल एक समूह को अभ्यास करने दें और दूसरे को रद्द करें।","कमरे की उपलब्धता की जाँच किए बिना वही योजना फिर घोषित करें।","दोनों समूहों को बिना किसी वैकल्पिक व्यवस्था के घर भेजें।"]'::jsonb,'अलग छोटे कमरे साझा उद्देश्य यानी अभ्यास जारी रखने का व्यावहारिक विकल्प देते हैं।','विकल्प चुनते समय मूल आवश्यकता को बनाए रखें।','मुख्य सभा-कक्ष बंद होने पर छोटे समूहों में चर्चा कराई जा सकती है।'),
('en','en-m1/3','Booking is confirmed, attendance forecast is uncertain.','The room for {e} is confirmed, but attendance may be higher than last week. Which message reports fact and prediction accurately?','["The room is confirmed. Attendance may be higher than last week.","The room may be booked, and attendance is guaranteed to rise.","The booking proves attendance will rise.","Neither the room nor the attendance forecast can be mentioned."]'::jsonb,'The first clause reports an established fact, while may correctly marks attendance as a prediction.','Signal uncertainty where evidence is incomplete.','A fixed budget can be reported as fact while final cost is still an estimate.'),
('hi','hi-m4/1','New attendees need check-in location.','{e} में नए प्रतिभागियों को पहुँचने पर {c} के मुख्य डेस्क पर पंजीकरण करना है। कौन-सा निर्देश उनके लिए सबसे स्पष्ट है?','["पहुँचने पर {c} के मुख्य डेस्क पर पंजीकरण करें।","पिछले वर्ष की प्रक्रिया के अनुसार पंजीकरण करें।","आंतरिक पंजीकरण संकेत का उपयोग करें, जिसे सभी जानते हैं।","पंजीकरण के लिए उचित स्थान स्वयं ढूँढ़ लें।"]'::jsonb,'यह निर्देश नए प्रतिभागियों को कार्रवाई, समय और स्थान स्पष्ट रूप से बताता है।','निर्देश में जरूरी पृष्ठभूमि जानकारी दें।','पहली बार आने वाले व्यक्ति के लिए केवल कार्यालय का कोड नहीं, उसका स्थान लिखें।'),
('hi','hi-a1/4','Only signed-up learners can join.','{e} में केवल पंजीकृत विद्यार्थियों को भाग लेने की अनुमति है। कौन-सा वाक्य शर्त और सही व्याकरण दोनों बनाए रखता है?','["जो विद्यार्थी पंजीकृत हैं, वे कार्यक्रम में भाग ले सकते हैं।","जो विद्यार्थी पंजीकृत हैं, वह कार्यक्रम में भाग ले सकता हूँ।","जो विद्यार्थी पंजीकृत नहीं हैं, वे ही भाग ले सकते हैं।","जो भी विद्यार्थी आएँ, वे बिना पंजीकरण भाग ले सकते हैं।"]'::jsonb,'जो विद्यार्थी के बहुवचन समूह से वे का मेल है और पंजीकरण की शर्त भी सही बनी रहती है।','जो के साथ संगत सर्वनाम और क्रिया चुनें।','जो यात्री समय पर आए हैं, वे पहले बैठ सकते हैं में बहुवचन का मेल है।'),
('en','en-m2/2','A longer trial gives stronger evidence of repeat use.','A colleague argues that a longer trial of {e} gives stronger evidence of repeat use. Which response concedes the valid point without exaggeration?','["I agree that a longer trial can provide stronger evidence of repeat use.","I agree that a short trial proves long-term use conclusively.","Repeat use can never be measured, regardless of duration.","A longer trial guarantees that every person will return."]'::jsonb,'The response acknowledges the methodological advantage of a longer trial without treating its outcome as certain.','Concede a valid reason, not an unproven conclusion.','A larger sample may improve confidence, but its findings still need analysis.'),
('en','en-m3/4','If the shared room is unavailable, offer a fallback.','The shared rehearsal room for {e} is unavailable. Both groups still need practice time. Which fallback preserves that common goal?','["Use two smaller available rooms for separate rehearsals.","Reserve the unavailable room again without checking.","Let one group rehearse and cancel the other''s session.","Postpone both rehearsals without proposing an alternative."]'::jsonb,'Separate available rooms preserve rehearsal time for both groups despite losing the shared room.','Choose a fallback that protects the underlying goal.','If a hall closes, smaller breakout spaces may preserve discussion time.'),
('en','en-m4/1','New attendees need check-in location.','New attendees at {e} must check in at the main desk in {c}. Which instruction is clearest for a first-time visitor?','["Check in at the main desk in {c} when you arrive.","Follow the procedure used at last year''s event.","Use the internal check-in code everyone already knows.","Report to whichever place operations previously discussed."]'::jsonb,'The instruction specifies the action, place and timing without assuming prior knowledge.','Write for the audience''s actual knowledge.','Give a visitor a room number or location rather than only an internal code.'),
('hi','hi-m2/2','Longer trial measures repeat use more reliably.','सहकर्मी का तर्क है कि {e} का लंबा परीक्षण बार-बार उपयोग का बेहतर प्रमाण दे सकता है। कौन-सा उत्तर इस उचित बात को स्वीकार करता है?','["मैं सहमत हूँ कि लंबा परीक्षण बार-बार उपयोग का बेहतर प्रमाण दे सकता है।","मैं मानता हूँ कि छोटे परीक्षण ने निरंतर उपयोग अंतिम रूप से सिद्ध कर दिया है।","परीक्षण की अवधि चाहे जो हो, उपयोग कभी मापा नहीं जा सकता।","लंबा परीक्षण यह निश्चित करता है कि हर व्यक्ति लौटेगा।"]'::jsonb,'उत्तर लंबे परीक्षण की उपयोगिता मानता है, पर किसी निश्चित परिणाम की गारंटी नहीं देता।','उचित तर्क स्वीकार करें, अप्रमाणित निष्कर्ष नहीं।','बड़ा नमूना विश्वास बढ़ा सकता है, लेकिन उसके परिणामों का विश्लेषण फिर भी आवश्यक है।'),
('hi','hi-a3/2','Note took longer to find.','{e} के नोट ढूँढ़ने में {p} को दस मिनट लगे। कौन-सा कथन इस समस्या का स्पष्ट और मापने योग्य प्रभाव बताता है?','["सही नोट खोजने में {p} के दस मिनट खर्च हुए।","{p} को पढ़ने में रुचि नहीं है।","नोटों की व्यवस्था हर दृष्टि से खराब है।","हर प्रतिभागी को नोट खोजने में बहुत कठिनाई हुई।"]'::jsonb,'दस मिनट का उल्लेख देखा गया ठोस प्रभाव बताता है, बिना व्यक्ति के इरादे या अन्य लोगों के अनुभव का अनुमान लगाए।','प्रभाव को वास्तविक और मापने योग्य विवरण से जोड़ें।','किसी देर का वर्णन करते समय अनुमान के बजाय प्रतीक्षा की अवधि बताएँ।'),
('hi','hi-a2/2','Claim: signs helped people find entry.','{e} में प्रवेश-संकेत लगाए गए। दावा है कि लोगों को प्रवेश द्वार ढूँढ़ने में मदद मिली। कौन-सा प्रमाण सीधे इस दावे से जुड़ता है?','["संकेत लगाने के बाद छह कम लोगों ने प्रवेश द्वार का रास्ता पूछा।","कार्यक्रम के लिए छह नए पोस्टर छापे गए।","संकेतों में पीले रंग का प्रयोग किया गया।","कार्यक्रम के आयोजक ने नए संकेत पसंद किए।"]'::jsonb,'रास्ता पूछने वाले लोगों की संख्या घटना सीधे प्रवेश द्वार ढूँढ़ने में सुधार का संकेत है; बाकी तथ्य अप्रत्यक्ष हैं।','दावे से सीधे जुड़ा माप चुनें।','समय बचने के दावे के लिए कार्य पूरा करने में लगा समय मापना उपयोगी है।'),
('hi','hi-a2/1','Agenda ki practical suggestion do.','{e} में नए प्रतिभागी पहले से तैयारी करना चाहते हैं। कौन-सा सुझाव बदलाव और उसके व्यावहारिक लाभ को स्पष्ट करता है?','["कार्यक्रम की कार्यसूची पहले भेजें ताकि नए प्रतिभागी तैयारी कर सकें।","कार्यसूची पहले भेजने से हर व्यक्ति की सफलता निश्चित होगी।","कार्यसूची केवल पुराने प्रतिभागियों को भेजें।","कार्यसूची की सफलता पर बात करें, लेकिन कोई बदलाव न सुझाएँ।"]'::jsonb,'पहले कार्यसूची भेजने का बदलाव और नए प्रतिभागियों की तैयारी का अपेक्षित लाभ दोनों स्पष्ट हैं।','सुझाव में कार्रवाई, लाभार्थी और अपेक्षित परिणाम बताएं।','बैठक की सामग्री पहले भेजने से प्रतिभागियों को उसे पढ़ने का समय मिल सकता है।'),
('en','en-a4/2','Room unconfirmed blocks invitations.','The room for {e} is not yet confirmed, so invitations cannot be sent. Which status sentence identifies the obstacle and its consequence?','["We cannot send invitations until the room is confirmed.","The invitations have already been sent, so the room must be confirmed.","The event is permanently cancelled.","The room is pending, but invitations have no connection to it."]'::jsonb,'Until links the unresolved room booking to the next action that is currently blocked.','Name the specific dependency and affected action.','A project cannot start delivery until the delivery address is verified.'),
('hi','hi-a3/3','One fix to filenames.','{e} की कई फ़ाइलें बिना तारीख के हैं और उन्हें ढूँढ़ना कठिन है। कौन-सा अनुरोध एक स्पष्ट, संभव सुधार माँगता है?','["कृपया प्रत्येक फ़ाइल के नाम में तारीख जोड़ें।","कृपया सारी व्यवस्था को किसी तरह बेहतर कर दें।","अब से कोई फ़ाइल साझा न करें।","फ़ाइलें खराब हैं, इसलिए स्वयं समझें कि क्या करना है।"]'::jsonb,'प्रत्येक फ़ाइल के नाम में तारीख जोड़ना एक विशेष और पूरा किया जा सकने वाला काम है।','अनुरोध में क्रिया और उसका लक्ष्य स्पष्ट रखें।','हर रिपोर्ट में लेखक का नाम जोड़ने का अनुरोध भी एक निश्चित सुधार है।'),
('en','en-a3/3','Ask for one manageable change.','The shared files for {e} have no dates in their names. Which request proposes one manageable improvement?','["Could you add the date to each file name?","Could you somehow improve the entire system?","Could you stop sharing files permanently?","Could you decide what I dislike about the files?"]'::jsonb,'Adding a date to each file name is a concrete, limited action that the recipient can carry out.','Name an actionable change rather than a vague demand.','Ask someone to label each report with its author instead of saying the reports are confusing.'),
('hi','hi-a4/1','Materials ready but room unconfirmed.','{e} की सामग्री तैयार है, लेकिन कमरे की पुष्टि अभी बाकी है। कौन-सा संक्षिप्त स्थिति-विवरण दोनों बातें सही बताता है?','["सामग्री तैयार है, लेकिन कमरे की पुष्टि बाकी है।","सामग्री और कमरा दोनों पूरी तरह तय हैं।","कमरा तय है, लेकिन सामग्री अभी तैयार नहीं है।","कमरे की पुष्टि बाकी होने से सामग्री का तैयार होना भी असंभव है।"]'::jsonb,'लेकिन तैयार सामग्री और लंबित कमरे के बीच स्थिति का अंतर स्पष्ट करता है, बिना किसी तथ्य को बदलकर।','स्थिति-विवरण में पूर्ण और लंबित काम अलग रखें।','प्रस्तुति तैयार हो पर उपकरण की पुष्टि बाकी हो तो दोनों स्थितियाँ साथ लिखें।'),
('hi','hi-a4/2','Room blocks sending invitations.','{e} का कमरा तय नहीं है, इसलिए निमंत्रण भेजना रुका हुआ है। कौन-सा वाक्य बाधा और उसके परिणाम को साफ बताता है?','["कमरा तय होने तक निमंत्रण नहीं भेजे जा सकते।","निमंत्रण भेज दिए गए हैं, इसलिए कमरा अपने आप तय हो गया।","कमरा तय न होने से कार्यक्रम हमेशा के लिए रद्द हो गया है।","कमरे की पुष्टि और निमंत्रण भेजने में कोई संबंध नहीं है।"]'::jsonb,'कमरा तय होने तक बताता है कि लंबित पुष्टि के कारण कौन-सा अगला काम रुका हुआ है।','बाधा के साथ प्रभावित अगला काम भी लिखें।','पते की पुष्टि न होने पर सामान भेजने में देरी हो सकती है।'),
('hi','hi-a2/5','Want to know if attendance improves.','{e} की व्यवस्था से उपस्थिति बेहतर होती है या नहीं, यह जाँचना है। कौन-सा अगला कदम मापने योग्य और तुलनीय परिणाम देगा?','["दो सत्रों में नई व्यवस्था आजमाकर उपस्थिति की पुराने समान सत्रों से तुलना करें।","एक अच्छे अनुभव के बाद व्यवस्था सफल घोषित करें।","नई व्यवस्था में केवल निमंत्रणों की संख्या गिनें, उपस्थिति नहीं।","परिणामों के बाद सफलता का मापदंड अपनी पसंद से चुनें।"]'::jsonb,'दोहराए गए सत्रों की पुराने समान सत्रों से उपस्थिति-तुलना जाँचने योग्य प्रमाण देती है।','बदलाव के परिणाम को उपयुक्त तुलना से मापें।','नई समय-सारणी से देरी कम हुई या नहीं, पुराने और नए सत्रों की देरी मापें।'),
('en','en-a3/2','Notes hard to find. Which gives a specific impact?','During preparation for {e}, {p} spent ten minutes locating the right notes. Which statement reports the concrete impact?','["{p} spent ten minutes locating the right notes.","{p} is not interested in learning.","The notes are bad in every possible way.","Every participant was unable to find any notes."]'::jsonb,'The ten-minute delay is an observable impact; the other statements infer intentions or generalise without evidence.','Report a specific consequence rather than judging a person.','Describe the five-minute wait for a file instead of calling the sender disorganised.'),
('hi','hi-a3/5','Follow-up on dated notes.','{e} की फ़ाइलों के नाम में तारीख जोड़ने का सुझाव दिया गया था। कौन-सा संदेश बदलाव और उसके वास्तविक लाभ की जाँच करता है?','["क्या फ़ाइलों में तारीखें जुड़ गईं? जाँचें कि अब नोट ढूँढ़ने में कम समय लगता है या नहीं।","तारीखें जुड़ी हैं, इसलिए सभी समस्याएँ निश्चित रूप से समाप्त हैं।","आपने शायद फिर लापरवाही की होगी।","अब फ़ाइलों की व्यवस्था पर कभी चर्चा न करें।"]'::jsonb,'संदेश पहले सुझाए गए काम की पुष्टि माँगता है और फिर उसके अपेक्षित परिणाम को जाँचता है।','अनुवर्ती समीक्षा में काम और उसका परिणाम दोनों जाँचें।','नए संकेत लगाने के बाद देखें कि रास्ता पूछने वालों की संख्या वास्तव में घटती है या नहीं।'),
('en','en-a3/4','Choose a clear, tactful message.','{p}''s notes for {e} are useful, but the file names lack topics. Which message is both tactful and clear?','["The notes are useful. Could you add the topic to each file name?","Your notes are useless because the file names are imperfect.","Perhaps something could somehow be changed later.","Thank you for the notes; no improvement is needed."]'::jsonb,'The message recognises what works and requests one specific improvement without criticising the person.','Pair a respectful acknowledgment with a clear request.','Thank someone for a draft and ask for one clearer heading.'),
('hi','hi-a3/1','Multiple files shared the same name.','{e} में तीन साझा फ़ाइलों के नाम एक जैसे थे। कौन-सा कथन व्यक्ति की नीयत का अनुमान लगाए बिना समस्या का वर्णन करता है?','["तीन साझा फ़ाइलों के नाम एक जैसे थे।","फ़ाइलें साझा करने वाले व्यक्ति को किसी की परवाह नहीं है।","इस कार्यक्रम के सभी लोग हमेशा लापरवाह रहते हैं।","एक जैसे नाम देखकर यह सिद्ध है कि फ़ाइलें जानबूझकर छिपाई गईं।"]'::jsonb,'तीन फ़ाइलों के नाम एक जैसे होना प्रत्यक्ष देखी गई बात है; इससे किसी की नीयत सिद्ध नहीं होती।','देखी हुई स्थिति और व्यक्ति की नीयत को अलग रखें।','चार पन्ने गायब हैं कहना, किसी के जानबूझकर हटाने का अनुमान लगाने से अधिक सटीक है।');
create temporary table quality_family_context(language text,context text,person text,city text,event text,primary key(language,context)) on commit drop;
insert into quality_family_context values
('en','Aman · Chennai','Aman','Chennai','a debate workshop'),
('hi','अमन · चेन्नई','अमन','चेन्नई','वाद-विवाद कार्यशाला'),
('en','Amir · Goa','Amir','Goa','a reading club'),
('hi','आमिर · गोवा','आमिर','गोवा','पठन समूह'),
('en','Anu · Lucknow','Anu','Lucknow','a storytelling session'),
('hi','अनु · लखनऊ','अनु','लखनऊ','कहानी-वाचन सत्र'),
('en','Arun · Gaya','Arun','Gaya','a photo walk'),
('hi','अरुण · गया','अरुण','गया','छायाचित्र भ्रमण'),
('en','Asha · Pune','Asha','Pune','a book exchange'),
('hi','आशा · पुणे','आशा','पुणे','पुस्तक-विनिमय'),
('en','Dev · Kochi','Dev','Kochi','a science fair'),
('hi','देव · कोच्चि','देव','कोच्चि','विज्ञान मेला'),
('en','Diya · Panaji','Diya','Panaji','a music recital'),
('hi','दिया · पणजी','दिया','पणजी','संगीत प्रस्तुति'),
('en','Ira · Surat','Ira','Surat','an open library day'),
('hi','इरा · सूरत','इरा','सूरत','खुले पुस्तकालय दिवस'),
('en','Jay · Indore','Jay','Indore','an art workshop'),
('hi','जय · इंदौर','जय','इंदौर','कला कार्यशाला'),
('en','Kabir · Jaipur','Kabir','Jaipur','a health-awareness meeting'),
('hi','कबीर · जयपुर','कबीर','जयपुर','स्वास्थ्य जागरूकता बैठक'),
('en','Kavya · Mumbai','Kavya','Mumbai','a film discussion'),
('hi','काव्या · मुंबई','काव्या','मुंबई','फिल्म परिचर्चा'),
('en','Manav · Raipur','Manav','Raipur','a welcome session'),
('hi','मानव · रायपुर','मानव','रायपुर','स्वागत सत्र'),
('en','Meera · Patna','Meera','Patna','a career talk'),
('hi','मीरा · पटना','मीरा','पटना','करियर परिचर्चा'),
('en','Neel · Agra','Neel','Agra','a heritage visit'),
('hi','नील · आगरा','नील','आगरा','विरासत भ्रमण'),
('en','Noor · Ranchi','Noor','Ranchi','a quiz competition'),
('hi','नूर · राँची','नूर','राँची','प्रश्नोत्तरी प्रतियोगिता'),
('en','Ravi · Delhi','Ravi','Delhi','a campus tour'),
('hi','रवि · दिल्ली','रवि','दिल्ली','परिसर भ्रमण'),
('en','Rehan · Kota','Rehan','Kota','a robotics demonstration'),
('hi','रेहान · कोटा','रेहान','कोटा','रोबोट प्रदर्शन'),
('en','Ria · Mysuru','Ria','Mysuru','a repair workshop'),
('hi','रिया · मैसूर','रिया','मैसूर','मरम्मत कार्यशाला'),
('en','Ritu · Udaipur','Ritu','Udaipur','a chess tournament'),
('hi','ऋतु · उदयपुर','ऋतु','उदयपुर','शतरंज प्रतियोगिता'),
('en','Sara · Nashik','Sara','Nashik','a language meetup'),
('hi','सारा · नासिक','सारा','नासिक','भाषा संवाद सत्र'),
('en','Tara · Bhopal','Tara','Bhopal','a poetry reading'),
('hi','तारा · भोपाल','तारा','भोपाल','काव्य-पाठ'),
('en','Zoya · Nagpur','Zoya','Nagpur','a school play'),
('hi','ज़ोया · नागपुर','ज़ोया','नागपुर','विद्यालय नाटक');
-- Match the actual archived source task and original live paired row.
create temporary table quality_family_replacements on commit drop as
with matched as (
 select n.id legacy_id,n.step_number,n.language,n.question->>'skill' skill,n.question->'curriculum_day' curriculum_day,
 r.prompt,r.options,r.explanation,r.revision,r.note,c.person,c.city,c.event
 from learning_private.practice_bank n
 join learning_private.practice_bank b on n.id='four-'||b.id and b.language=n.language
 join quality_family_recipe r on r.language=b.language and r.source=b.source and r.task=split_part(b.question->>'prompt',' — ',2)
 join quality_family_context c on c.language=b.language and c.context=split_part(b.question->>'prompt',' — ',1)
 where n.question->>'format'='paired' and n.step_number between 61 and 150 and (n.published or exists(
  select 1 from learning_private.practice_bank ready where ready.id='quality-single-'||n.id))
), rendered as (
 select m.*,replace(replace(replace(prompt,'{p}',person),'{c}',city),'{e}',event) prompt_text,
  (select jsonb_agg(replace(replace(replace(o,'{p}',person),'{c}',city),'{e}',event) order by ord)
   from jsonb_array_elements_text(options) with ordinality x(o,ord)) choices,
  replace(replace(replace(explanation,'{p}',person),'{c}',city),'{e}',event) feedback
 from matched m
)
select legacy_id,'quality-single-'||legacy_id id,step_number,language,
 jsonb_build_object('type','mcq','language',language,'prompt',prompt_text,'options',choices,
 'skill',skill,'curriculum_day',curriculum_day,'policy_version',3,'reviewed',true,
 'review_method','curated_template_review','explanation',feedback,'revision',revision,'learning_note',note) question,
 jsonb_build_object('type','mcq','value',choices->>0,'variants',jsonb_build_array(choices->>0)) solution
from rendered;
do $$
begin
 if not exists(select 1 from quality_family_replacements) then raise exception 'No matched curriculum families'; end if;
 if exists(select 1 from quality_family_replacements q
   where not learning_private.valid_four_mcq(q.question,q.solution)
   or length(q.question->>'prompt') not between 25 and 260
   or length(q.question->>'explanation') not between 45 and 300
   or length(q.question->>'revision') not between 10 and 180
   or length(q.question->>'learning_note') not between 20 and 240
   or q.question->>'prompt' ~ '[{}]' or q.question->>'prompt' like '%'||chr(10)||'%'
   or (q.language='hi' and (q.question->>'prompt' ~ '[A-Za-z]' or q.question->>'explanation' ~ '[A-Za-z]'))
   or q.question->>'curriculum_day' is null
 ) then raise exception 'Invalid rendered question'; end if;
 if exists(select 1 from quality_family_replacements group by step_number,language,question->>'prompt' having count(*)>1) then
   raise exception 'Duplicate prompt within a practice cell'; end if;
 if exists(select 1 from quality_family_replacements q join learning_private.practice_bank b using(id)
  where b.question<>q.question or b.solution<>q.solution or b.step_number<>q.step_number or b.language<>q.language) then
   raise exception 'Replacement identifier collision'; end if;
end $$;
insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
select id,step_number,language,question,solution,'curated-quality' from quality_family_replacements
on conflict(id) do nothing;
do $$
begin
 if exists(select 1 from quality_family_replacements q where not exists(
  select 1 from learning_private.practice_bank b where b.id=q.id and b.published and b.question=q.question and b.solution=q.solution)) then
  raise exception 'Missing reviewed replacement'; end if;
end $$;
update learning_private.practice_bank b set published=false
from quality_family_replacements q where b.id=q.legacy_id and b.published;
-- Apply the quality cutoff only when distinct eligible prompts can fill a session.
do $$
declare definition text;
begin
 select pg_get_functiondef('learning_private.practice_candidates(integer,text)'::regprocedure) into definition;
 if strpos(definition,'count(*) from eligible good')>0 then
  definition:=replace(definition,'count(*) from eligible good','count(distinct md5(lower(good.question->>''prompt''))) from eligible good');
  execute definition;
 end if;
end $$;
-- Check every affected level's rolling candidates and single-choice capacity.
do $$
declare s integer; lang text;
begin
 for s in 61..150 loop
  foreach lang in array array['en','hi'] loop
   if (select count(*) from learning_private.practice_candidates(s,lang))<60 then
    raise exception 'Replacement would reduce coverage at %/%',s,lang; end if;
   if (select count(*) from learning_private.practice_candidates(s,lang) c where c.question->>'type'='mcq')<30 then
    raise exception 'Replacement would reduce MCQ coverage at %/%',s,lang; end if;
  end loop;
 end loop;
end $$;
-- Review the four remaining short generated explanations individually.
update learning_private.practice_bank b set question=b.question||jsonb_build_object('explanation',v.explanation,'revision',v.revision,'learning_note',v.note)
from (values
('en','Which pronoun refers to a group of people including yourself?','We is the first-person plural pronoun: it includes the speaker and at least one other person.','Use we when you are part of the group.','Compare I for one speaker with we for the speaker and others.'),
('en','Choose the correct sentence to describe your location: ''I ___ at the office.''','Use am after the subject I in the present tense: I am at the office.','Practice I am, you are, and he or she is.','The verb be changes with its subject; I takes am in the present tense.'),
('hi','सही क्रिया चुनें: हम तैयार ____।','कर्ता ‘हम’ बहुवचन है, इसलिए इस वाक्य में ‘हैं’ का प्रयोग होगा: हम तैयार हैं।','मैं तैयार हूँ और हम तैयार हैं बोलकर अंतर समझें।','कर्ता के वचन के अनुसार सहायक क्रिया बदलती है।'),
('hi','इनमें से फल कौन सा है?','आम पेड़ पर उगने वाला फल है। भोजन की सामान्य श्रेणियों में बाकी दिए गए विकल्प सब्जियाँ हैं।','फल और सब्जियों के अलग उदाहरण याद करें।','खाद्य पदार्थों के नाम उनकी सामान्य श्रेणियों के अनुसार सीखें।')) v(language,prompt,explanation,revision,note)
where b.published and b.source='gemini' and b.language=v.language and b.question->>'prompt'=v.prompt
 and length(coalesce(b.question->>'explanation',''))<45;
-- Reviewed missing notes for authored fill questions: match the original feedback and answer.
update learning_private.practice_bank b set question=b.question||jsonb_build_object('explanation',v.explanation,'revision',v.revision,'learning_note',v.note,
 'prompt',case when b.language='hi' then 'रिक्त स्थान में उचित विशेषण भरें: '||split_part(b.question->>'prompt','Missing word: ',2) else b.question->>'prompt' end)
from (values
('en','Do past events mein jo pehle hua usko had + past participle se mark kar sakte ho. Poora example: Ria had sent the papers before Manav arrived.','Agar before/after se order already clear hai, simple past bhi natural ho sakta hai.','sent','Use the past participle sent after had to show that the papers were sent before another past event.','Send → sent → sent. Say the full sentence to practice past perfect.','Past perfect uses had + past participle for the earlier of two past actions.'),
('en','Do past events mein jo pehle hua usko had + past participle se mark kar sakte ho. Poora example: Ritu had sent the papers before Ravi arrived.','Agar before/after se order already clear hai, simple past bhi natural ho sakta hai.','sent','Use the past participle sent after had to show that the papers were sent before another past event.','Send → sent → sent. Say the full sentence to practice past perfect.','Past perfect uses had + past participle for the earlier of two past actions.'),
('en','Kuch common verbs ed nahi lete. Go → went, buy → bought, have → had. Poora example: Jay went to Indore last week.','Form yaad rakhna hota hai. Went ke saath extra did positive statement mein mat jodo.','went','Went is the irregular simple-past form of go; last week indicates a completed past trip.','Contrast go today with went last week.','Irregular past forms must be learned; go becomes went, not goed.'),
('en','Finished past actions ke liye regular verb mein ed add hota hai, jaise walk → walked. Poora example: Yesterday Diya walked home.','Verb already e par khatam ho toh sirf d add karo, jaise close → closed.','walked','Yesterday marks a finished action, so the regular verb walk takes the past ending -ed.','Say walk today and walked yesterday.','Regular verbs generally form the simple past by adding -ed.'),
('en','Finished past actions ke liye regular verb mein ed add hota hai, jaise walk → walked. Poora example: Yesterday Ira walked home.','Verb already e par khatam ho toh sirf d add karo, jaise close → closed.','walked','Yesterday marks a finished action, so the regular verb walk takes the past ending -ed.','Say walk today and walked yesterday.','Regular verbs generally form the simple past by adding -ed.'),
('en','Kuch common verbs ed nahi lete. Go → went, buy → bought, have → had. Poora example: Manav went to Raipur last week.','Form yaad rakhna hota hai. Went ke saath extra did positive statement mein mat jodo.','went','Went is the irregular simple-past form of go; last week indicates a completed past trip.','Contrast go today with went last week.','Irregular past forms must be learned; go becomes went, not goed.'),
('en','Set a scene with time and place: Pehle reader ko time, place aur main people do, phir action.
Use past continuous for background: Ongoing background ke liye was/were + ing, short interrupting action ke liye simple past useful hai.
Show earlier past with had: Do past events mein jo pehle hua usko had + past participle se mark kar sakte ho.
Link cause and result: Because cause introduce karta hai; so result. Clause ka order aur relation dono check karo.
Tell the outcome precisely: Outcome mein kya badla, kis ke liye aur kitne time mein yeh batao. Poora example: Dev had sent the papers before Ria arrived.','Set a scene with time and place: Jab incident important ho toh background ek short line mein kaafi hai.
Use past continuous for background: Continuous dono actions mein mat lagao jab ek sudden event ho.
Show earlier past with had: Agar before/after se order already clear hai, simple past bhi natural ho sakta hai.
Link cause and result: Because aur so ek hi simple pattern mein double connector na banao.
Tell the outcome precisely: Evidence chhota hai toh broad success claim mat banao.','sent','Use the past participle sent after had to show that the papers were sent before another past event.','Send → sent → sent. Say the full sentence to practice past perfect.','Past perfect uses had + past participle for the earlier of two past actions.'),
('en','Regular past with ed: Finished past actions ke liye regular verb mein ed add hota hai, jaise walk → walked.
Common irregular past: Kuch common verbs ed nahi lete. Go → went, buy → bought, have → had.
Questions with did: Past question mein did ke baad subject aur base verb lagao.
Past negatives: Didn’t ke baad base verb rakho, jaise didn’t call.
Sequence a past story: Past narrative mein first, next aur finally se sequence clear karo. Poora example: Yesterday Rehan walked home.','Regular past with ed: Verb already e par khatam ho toh sirf d add karo, jaise close → closed.
Common irregular past: Form yaad rakhna hota hai. Went ke saath extra did positive statement mein mat jodo.
Questions with did: Did already past dikhata hai. Did you went? ke badle Did you go?
Past negatives: Was/were statements ka negative wasn’t/weren’t se banta hai, didn’t was se nahi.
Sequence a past story: Action ka order time markers se define karo, sirf past tense se nahi.','walked','Yesterday marks a finished action, so the regular verb walk takes the past ending -ed.','Say walk today and walked yesterday.','Regular verbs generally form the simple past by adding -ed.'),
('en','Regular past with ed: Finished past actions ke liye regular verb mein ed add hota hai, jaise walk → walked.
Common irregular past: Kuch common verbs ed nahi lete. Go → went, buy → bought, have → had.
Questions with did: Past question mein did ke baad subject aur base verb lagao.
Past negatives: Didn’t ke baad base verb rakho, jaise didn’t call.
Sequence a past story: Past narrative mein first, next aur finally se sequence clear karo. Poora example: Yesterday Ira walked home.','Regular past with ed: Verb already e par khatam ho toh sirf d add karo, jaise close → closed.
Common irregular past: Form yaad rakhna hota hai. Went ke saath extra did positive statement mein mat jodo.
Questions with did: Did already past dikhata hai. Did you went? ke badle Did you go?
Past negatives: Was/were statements ka negative wasn’t/weren’t se banta hai, didn’t was se nahi.
Sequence a past story: Action ka order time markers se define karo, sirf past tense se nahi.','walked','Yesterday marks a finished action, so the regular verb walk takes the past ending -ed.','Say walk today and walked yesterday.','Regular verbs generally form the simple past by adding -ed.'),
('en','Set a scene with time and place: Pehle reader ko time, place aur main people do, phir action.
Use past continuous for background: Ongoing background ke liye was/were + ing, short interrupting action ke liye simple past useful hai.
Show earlier past with had: Do past events mein jo pehle hua usko had + past participle se mark kar sakte ho.
Link cause and result: Because cause introduce karta hai; so result. Clause ka order aur relation dono check karo.
Tell the outcome precisely: Outcome mein kya badla, kis ke liye aur kitne time mein yeh batao. Poora example: Ria had sent the papers before Manav arrived.','Set a scene with time and place: Jab incident important ho toh background ek short line mein kaafi hai.
Use past continuous for background: Continuous dono actions mein mat lagao jab ek sudden event ho.
Show earlier past with had: Agar before/after se order already clear hai, simple past bhi natural ho sakta hai.
Link cause and result: Because aur so ek hi simple pattern mein double connector na banao.
Tell the outcome precisely: Evidence chhota hai toh broad success claim mat banao.','sent','Use the past participle sent after had to show that the papers were sent before another past event.','Send → sent → sent. Say the full sentence to practice past perfect.','Past perfect uses had + past participle for the earlier of two past actions.'),
('en','Give one instruction at a time: Imperative mein base verb se start karo, jaise Turn left ya Go straight.
Use landmarks: Near aur opposite relational information dete hain. Between ko usually do landmarks chahiye.
Check you understood: Ek instruction repeat karke confirmation maango. Do I turn left after the gate? jaisa specific sawal use karo.
Ask prices and quantities: How much se price, how many se count poochho.
Confirm a purchase: Order ko quantity aur item naam ke saath repeat karo. Then payment ya change confirm karo. Poora example: Turn left at the corner, Ira.','Give one instruction at a time: Negative instruction Don’t + verb se banti hai.
Use landmarks: Next to aur opposite alag directions hain, same meaning mat samjho.
Check you understood: Repeat karo to change left/right ya landmark mat badlo.
Ask prices and quantities: How much also uncountable quantity ke liye hai, jaise how much water.
Confirm a purchase: Plural noun use karo jab quantity one se zyada ho.','Turn','A direct instruction starts with the base verb Turn. Left specifies the direction.','Practice Turn left, Turn right and Go straight.','Imperatives use the base verb without an explicit subject.'),
('en','Imperative mein base verb se start karo, jaise Turn left ya Go straight. Poora example: Turn left at the corner, Ira.','Negative instruction Don’t + verb se banti hai.','Turn','A direct instruction starts with the base verb Turn. Left specifies the direction.','Practice Turn left, Turn right and Go straight.','Imperatives use the base verb without an explicit subject.'),
('en','Imperative mein base verb se start karo, jaise Turn left ya Go straight. Poora example: Turn left at the corner, Diya.','Negative instruction Don’t + verb se banti hai.','Turn','A direct instruction starts with the base verb Turn. Left specifies the direction.','Practice Turn left, Turn right and Go straight.','Imperatives use the base verb without an explicit subject.'),
('en','Give one instruction at a time: Imperative mein base verb se start karo, jaise Turn left ya Go straight.
Use landmarks: Near aur opposite relational information dete hain. Between ko usually do landmarks chahiye.
Check you understood: Ek instruction repeat karke confirmation maango. Do I turn left after the gate? jaisa specific sawal use karo.
Ask prices and quantities: How much se price, how many se count poochho.
Confirm a purchase: Order ko quantity aur item naam ke saath repeat karo. Then payment ya change confirm karo. Poora example: Turn left at the corner, Rehan.','Give one instruction at a time: Negative instruction Don’t + verb se banti hai.
Use landmarks: Next to aur opposite alag directions hain, same meaning mat samjho.
Check you understood: Repeat karo to change left/right ya landmark mat badlo.
Ask prices and quantities: How much also uncountable quantity ke liye hai, jaise how much water.
Confirm a purchase: Plural noun use karo jab quantity one se zyada ho.','Turn','A direct instruction starts with the base verb Turn. Left specifies the direction.','Practice Turn left, Turn right and Go straight.','Imperatives use the base verb without an explicit subject.'),
('hi','संज्ञा: खास naam aur category: Insaan, cheez, jagah ya idea ka naam sangya hai. Shehar category hai aur पुणे ek specific naam.
लिंग se adjective badlo: लड़का अच्छा, लड़की अच्छी. कुछ adjectives jaise अच्छा agreement dikhate hain.
Regular masculine plurals: Kai -आ ending masculine nouns ka direct plural -ए hota hai, jaise लड़का → लड़के.
Feminine plurals: किताब → किताबें; लड़की → लड़कियाँ. Ending ke hisaab se plural pattern badal sakta hai.
यह/वह aur ये/वे: यह/वह commonly singular, ये/वे plural. पास ki multiple things ke liye ये use karo. Poora example: पुणे में एक अच्छी लड़की है।','संज्ञा: खास naam aur category: Hindi script mein proper noun ke liye capital letters nahi hote. Meaning se pehchano.
लिंग se adjective badlo: सुंदर aur साफ़ jaise kai adjectives ka form ling se nahi badalta.
Regular masculine plurals: राजा ka direct plural राजा ho sakta hai. Sab -आ words ko ek jaise mat badlo.
Feminine plurals: किताबों jaise forms postposition ke pehle aate hain, jaise किताबों में. Direct plural किताबें hai.
यह/वह aur ये/वे: Respect mein singular person ke liye वे ya ये ke saath plural verb aa sakta hai.','अच्छी','‘लड़की’ स्त्रीलिंग एकवचन संज्ञा है, इसलिए उसका गुण बताने वाला शब्द ‘अच्छी’ होगा।','अच्छा लड़का और अच्छी लड़की बोलकर तुलना करें।','अच्छा जैसे बदलने वाले विशेषण संज्ञा के लिंग और वचन के अनुसार रूप बदलते हैं।'),
('en','At for clock time: Exact clock time aur noon ke saath at use karo.
On days and dates: Day aur date ke saath on lagao, jaise on Monday aur on 7 May.
In months and cities: Bade time periods aur cities ke liye in use karo.
On, under and next to: On surface ka contact batata hai, under neeche aur next to bilkul paas.
Ask a simple schedule question: Where jagah ke liye aur when samay ke liye use karo. Is/are ko subject ke pehle rakho. Poora example: Ira arrives at 10:28.','At for clock time: In the morning time period hai, lekin at night common fixed expression hai.
On days and dates: Month akela ho toh in May, full date ho toh on 7 May.
In months and cities: Clock time at aur din on se aata hai, lekin place ke saath unke alag meanings ho sakte hain.
On, under and next to: Near ka matlab kareeb hota hai, next to usually seedhe bagal mein.
Ask a simple schedule question: What time exact clock time maangta hai, when date ya period bhi maang sakta hai.','at','Use at before a specific clock time, rather than on or in.','Practice at nine o’clock and at noon.','Use at for exact times, on for dates and in for longer periods.'),
('en','At for clock time: Exact clock time aur noon ke saath at use karo.
On days and dates: Day aur date ke saath on lagao, jaise on Monday aur on 7 May.
In months and cities: Bade time periods aur cities ke liye in use karo.
On, under and next to: On surface ka contact batata hai, under neeche aur next to bilkul paas.
Ask a simple schedule question: Where jagah ke liye aur when samay ke liye use karo. Is/are ko subject ke pehle rakho. Poora example: Rehan arrives at 10:13.','At for clock time: In the morning time period hai, lekin at night common fixed expression hai.
On days and dates: Month akela ho toh in May, full date ho toh on 7 May.
In months and cities: Clock time at aur din on se aata hai, lekin place ke saath unke alag meanings ho sakte hain.
On, under and next to: Near ka matlab kareeb hota hai, next to usually seedhe bagal mein.
Ask a simple schedule question: What time exact clock time maangta hai, when date ya period bhi maang sakta hai.','at','Use at before a specific clock time, rather than on or in.','Practice at nine o’clock and at noon.','Use at for exact times, on for dates and in for longer periods.'),
('en','At for clock time: Exact clock time aur noon ke saath at use karo.
On days and dates: Day aur date ke saath on lagao, jaise on Monday aur on 7 May.
In months and cities: Bade time periods aur cities ke liye in use karo.
On, under and next to: On surface ka contact batata hai, under neeche aur next to bilkul paas.
Ask a simple schedule question: Where jagah ke liye aur when samay ke liye use karo. Is/are ko subject ke pehle rakho. Poora example: The class starts on 1 May.','At for clock time: In the morning time period hai, lekin at night common fixed expression hai.
On days and dates: Month akela ho toh in May, full date ho toh on 7 May.
In months and cities: Clock time at aur din on se aata hai, lekin place ke saath unke alag meanings ho sakte hain.
On, under and next to: Near ka matlab kareeb hota hai, next to usually seedhe bagal mein.
Ask a simple schedule question: What time exact clock time maangta hai, when date ya period bhi maang sakta hai.','on','Use on before a calendar date that includes a day and month.','Contrast on 7 May with in May.','On introduces days and dates; in introduces months without a day.'),
('en','At for clock time: Exact clock time aur noon ke saath at use karo.
On days and dates: Day aur date ke saath on lagao, jaise on Monday aur on 7 May.
In months and cities: Bade time periods aur cities ke liye in use karo.
On, under and next to: On surface ka contact batata hai, under neeche aur next to bilkul paas.
Ask a simple schedule question: Where jagah ke liye aur when samay ke liye use karo. Is/are ko subject ke pehle rakho. Poora example: The class starts on 8 May.','At for clock time: In the morning time period hai, lekin at night common fixed expression hai.
On days and dates: Month akela ho toh in May, full date ho toh on 7 May.
In months and cities: Clock time at aur din on se aata hai, lekin place ke saath unke alag meanings ho sakte hain.
On, under and next to: Near ka matlab kareeb hota hai, next to usually seedhe bagal mein.
Ask a simple schedule question: What time exact clock time maangta hai, when date ya period bhi maang sakta hai.','on','Use on before a calendar date that includes a day and month.','Contrast on 7 May with in May.','On introduces days and dates; in introduces months without a day.'),
('en','Bade time periods aur cities ke liye in use karo. Poora example: Ria lives in Mysuru.','Clock time at aur din on se aata hai, lekin place ke saath unke alag meanings ho sakte hain.','in','Use in to describe living within the boundaries of a city.','Practice I live in Patna and I live in Delhi.','In indicates location within a place, especially a city or country.'),
('en','Bade time periods aur cities ke liye in use karo. Poora example: Ritu lives in Udaipur.','Clock time at aur din on se aata hai, lekin place ke saath unke alag meanings ho sakte hain.','in','Use in to describe living within the boundaries of a city.','Practice I live in Patna and I live in Delhi.','In indicates location within a place, especially a city or country.'),
('en','Common and proper nouns: Common noun ek category batata hai, jaise city. Proper noun exact naam batata hai, jaise Pune.
A before consonant sounds: Ek countable cheez pehli baar introduce karte hue consonant sound se pehle a lagao.
An before vowel sounds: Vowel sound se shuru hone wali ek countable cheez ke pehle an use karo.
Regular and irregular plurals: Zyada nouns ke plural mein s lagta hai. Agar word s, x, sh ya ch par khatam ho, aksar es lagta hai.
This, that, these, those: This/that ek cheez ke liye, these/those ek se zyada ke liye. This/these paas, that/those door. Poora example: Asha bought a book.','Common and proper nouns: Naam ka pehla letter capital hota hai, sentence ke beech mein bhi.
A before consonant sounds: A/an letters se nahi, sound se decide hota hai. University ka sound y se shuru hai, isliye a university.
An before vowel sounds: Hour mein h silent hai, isliye an hour.
Regular and irregular plurals: Child ka plural children aur person ka people hai. Unmein regular s mat jodo.
This, that, these, those: This is aur these are ki subject-verb matching bhi check karo.','a','Use a before a singular countable noun starting with a consonant sound.','Compare a book with an apple.','Choose a or an based on the first sound, not just the written letter.'),
('en','Common and proper nouns: Common noun ek category batata hai, jaise city. Proper noun exact naam batata hai, jaise Pune.
A before consonant sounds: Ek countable cheez pehli baar introduce karte hue consonant sound se pehle a lagao.
An before vowel sounds: Vowel sound se shuru hone wali ek countable cheez ke pehle an use karo.
Regular and irregular plurals: Zyada nouns ke plural mein s lagta hai. Agar word s, x, sh ya ch par khatam ho, aksar es lagta hai.
This, that, these, those: This/that ek cheez ke liye, these/those ek se zyada ke liye. This/these paas, that/those door. Poora example: Jay bought a ticket.','Common and proper nouns: Naam ka pehla letter capital hota hai, sentence ke beech mein bhi.
A before consonant sounds: A/an letters se nahi, sound se decide hota hai. University ka sound y se shuru hai, isliye a university.
An before vowel sounds: Hour mein h silent hai, isliye an hour.
Regular and irregular plurals: Child ka plural children aur person ka people hai. Unmein regular s mat jodo.
This, that, these, those: This is aur these are ki subject-verb matching bhi check karo.','a','Use a before a singular countable noun starting with a consonant sound.','Compare a book with an apple.','Choose a or an based on the first sound, not just the written letter.'),
('en','Exact clock time aur noon ke saath at use karo. Poora example: Diya arrives at 11:38.','In the morning time period hai, lekin at night common fixed expression hai.','at','Use at before a specific clock time, rather than on or in.','Practice at nine o’clock and at noon.','Use at for exact times, on for dates and in for longer periods.'),
('en','Exact clock time aur noon ke saath at use karo. Poora example: Ira arrives at 10:28.','In the morning time period hai, lekin at night common fixed expression hai.','at','Use at before a specific clock time, rather than on or in.','Practice at nine o’clock and at noon.','Use at for exact times, on for dates and in for longer periods.'),
('en','May I ya Can I se permission maango. Dono ke baad base verb use karo. Poora example: May I use the shirt, Manav?','May I formal ya vinamra choice hai. Can you doosre person se action maangta hai.','use','After May I, choose the base verb use when asking permission to use an object.','Practice May I use your pen?','A modal verb such as may is followed by the base form of the main verb.'),
('en','May I ya Can I se permission maango. Dono ke baad base verb use karo. Poora example: May I use the ticket, Jay?','May I formal ya vinamra choice hai. Can you doosre person se action maangta hai.','use','After May I, choose the base verb use when asking permission to use an object.','Practice May I use your pen?','A modal verb such as may is followed by the base form of the main verb.'),
('en','Regular past with ed: Finished past actions ke liye regular verb mein ed add hota hai, jaise walk → walked.
Common irregular past: Kuch common verbs ed nahi lete. Go → went, buy → bought, have → had.
Questions with did: Past question mein did ke baad subject aur base verb lagao.
Past negatives: Didn’t ke baad base verb rakho, jaise didn’t call.
Sequence a past story: Past narrative mein first, next aur finally se sequence clear karo. Poora example: Asha went to Pune last week.','Regular past with ed: Verb already e par khatam ho toh sirf d add karo, jaise close → closed.
Common irregular past: Form yaad rakhna hota hai. Went ke saath extra did positive statement mein mat jodo.
Questions with did: Did already past dikhata hai. Did you went? ke badle Did you go?
Past negatives: Was/were statements ka negative wasn’t/weren’t se banta hai, didn’t was se nahi.
Sequence a past story: Action ka order time markers se define karo, sirf past tense se nahi.','went','Went is the irregular simple-past form of go; last week indicates a completed past trip.','Contrast go today with went last week.','Irregular past forms must be learned; go becomes went, not goed.'),
('en','Regular past with ed: Finished past actions ke liye regular verb mein ed add hota hai, jaise walk → walked.
Common irregular past: Kuch common verbs ed nahi lete. Go → went, buy → bought, have → had.
Questions with did: Past question mein did ke baad subject aur base verb lagao.
Past negatives: Didn’t ke baad base verb rakho, jaise didn’t call.
Sequence a past story: Past narrative mein first, next aur finally se sequence clear karo. Poora example: Jay went to Indore last week.','Regular past with ed: Verb already e par khatam ho toh sirf d add karo, jaise close → closed.
Common irregular past: Form yaad rakhna hota hai. Went ke saath extra did positive statement mein mat jodo.
Questions with did: Did already past dikhata hai. Did you went? ke badle Did you go?
Past negatives: Was/were statements ka negative wasn’t/weren’t se banta hai, didn’t was se nahi.
Sequence a past story: Action ka order time markers se define karo, sirf past tense se nahi.','went','Went is the irregular simple-past form of go; last week indicates a completed past trip.','Contrast go today with went last week.','Irregular past forms must be learned; go becomes went, not goed.'),
('en','Roz ya aksar hone wale kaam ke liye simple present use karo. I, you, we, they ke saath base verb. Poora example: Diya and Kavya walk to school every day.','Right now chal rahe kaam ke liye aksar be + ing use hota hai.','walk','A habit with two people as the subject takes the base verb walk in the simple present.','Compare They walk every day with She walks every day.','Plural subjects use the base form in affirmative simple-present sentences.'),
('en','Roz ya aksar hone wale kaam ke liye simple present use karo. I, you, we, they ke saath base verb. Poora example: Ira and Neel walk to school every day.','Right now chal rahe kaam ke liye aksar be + ing use hota hai.','walk','A habit with two people as the subject takes the base verb walk in the simple present.','Compare They walk every day with She walks every day.','Plural subjects use the base form in affirmative simple-present sentences.'),
('en','Simple present for habits: Roz ya aksar hone wale kaam ke liye simple present use karo. I, you, we, they ke saath base verb.
He, she and third-person s: Ek naam, he, she ya it ke saath habit wale verb par aksar s lagta hai.
Frequency words: Usually aur often main verb se pehle aate hain. Be ke saath woh be ke baad aate hain.
Don’t and doesn’t: I, you, we, they ke saath don’t aur single third-person subject ke saath doesn’t use karo.
Order a routine: First, then aur after that se steps ka order dikhao. Morning routine mein present tense consistent rakho. Poora example: Ira and Neel walk to school every day.','Simple present for habits: Right now chal rahe kaam ke liye aksar be + ing use hota hai.
He, she and third-person s: Go → goes, study → studies, aur have → has.
Frequency words: Sometimes sentence ke shuru mein bhi aa sakta hai.
Don’t and doesn’t: Negative helper ke baad main verb base form mein aata hai, jaise doesn’t walk.
Order a routine: Before aur after order badal sakte hain, isliye sirf shabdon ki position dekhna kaafi nahi.','walk','A habit with two people as the subject takes the base verb walk in the simple present.','Compare They walk every day with She walks every day.','Plural subjects use the base form in affirmative simple-present sentences.'),
('en','Simple present for habits: Roz ya aksar hone wale kaam ke liye simple present use karo. I, you, we, they ke saath base verb.
He, she and third-person s: Ek naam, he, she ya it ke saath habit wale verb par aksar s lagta hai.
Frequency words: Usually aur often main verb se pehle aate hain. Be ke saath woh be ke baad aate hain.
Don’t and doesn’t: I, you, we, they ke saath don’t aur single third-person subject ke saath doesn’t use karo.
Order a routine: First, then aur after that se steps ka order dikhao. Morning routine mein present tense consistent rakho. Poora example: Rehan and Ira walk to school every day.','Simple present for habits: Right now chal rahe kaam ke liye aksar be + ing use hota hai.
He, she and third-person s: Go → goes, study → studies, aur have → has.
Frequency words: Sometimes sentence ke shuru mein bhi aa sakta hai.
Don’t and doesn’t: Negative helper ke baad main verb base form mein aata hai, jaise doesn’t walk.
Order a routine: Before aur after order badal sakte hain, isliye sirf shabdon ki position dekhna kaafi nahi.','walk','A habit with two people as the subject takes the base verb walk in the simple present.','Compare They walk every day with She walks every day.','Plural subjects use the base form in affirmative simple-present sentences.'),
('en','Vowel sound se shuru hone wali ek countable cheez ke pehle an use karo. Poora example: Ria found an ant.','Hour mein h silent hai, isliye an hour.','an','Use an before a singular countable noun that starts with a vowel sound.','Compare an office with a shop.','An comes before a vowel sound; a comes before a consonant sound.'),
('en','Vowel sound se shuru hone wali ek countable cheez ke pehle an use karo. Poora example: Ritu found an office.','Hour mein h silent hai, isliye an hour.','an','Use an before a singular countable noun that starts with a vowel sound.','Compare an office with a shop.','An comes before a vowel sound; a comes before a consonant sound.'),
('hi','संज्ञा: खास naam aur category: Insaan, cheez, jagah ya idea ka naam sangya hai. Shehar category hai aur पुणे ek specific naam.
लिंग se adjective badlo: लड़का अच्छा, लड़की अच्छी. कुछ adjectives jaise अच्छा agreement dikhate hain.
Regular masculine plurals: Kai -आ ending masculine nouns ka direct plural -ए hota hai, jaise लड़का → लड़के.
Feminine plurals: किताब → किताबें; लड़की → लड़कियाँ. Ending ke hisaab se plural pattern badal sakta hai.
यह/वह aur ये/वे: यह/वह commonly singular, ये/वे plural. पास ki multiple things ke liye ये use karo. Poora example: इंदौर में एक अच्छी लड़की है।','संज्ञा: खास naam aur category: Hindi script mein proper noun ke liye capital letters nahi hote. Meaning se pehchano.
लिंग se adjective badlo: सुंदर aur साफ़ jaise kai adjectives ka form ling se nahi badalta.
Regular masculine plurals: राजा ka direct plural राजा ho sakta hai. Sab -आ words ko ek jaise mat badlo.
Feminine plurals: किताबों jaise forms postposition ke pehle aate hain, jaise किताबों में. Direct plural किताबें hai.
यह/वह aur ये/वे: Respect mein singular person ke liye वे ya ये ke saath plural verb aa sakta hai.','अच्छी','‘लड़की’ स्त्रीलिंग एकवचन संज्ञा है, इसलिए उसका गुण बताने वाला शब्द ‘अच्छी’ होगा।','अच्छा लड़का और अच्छी लड़की बोलकर तुलना करें।','अच्छा जैसे बदलने वाले विशेषण संज्ञा के लिंग और वचन के अनुसार रूप बदलते हैं।'),
('en','At for clock time: Exact clock time aur noon ke saath at use karo.
On days and dates: Day aur date ke saath on lagao, jaise on Monday aur on 7 May.
In months and cities: Bade time periods aur cities ke liye in use karo.
On, under and next to: On surface ka contact batata hai, under neeche aur next to bilkul paas.
Ask a simple schedule question: Where jagah ke liye aur when samay ke liye use karo. Is/are ko subject ke pehle rakho. Poora example: Dev lives in Kochi.','At for clock time: In the morning time period hai, lekin at night common fixed expression hai.
On days and dates: Month akela ho toh in May, full date ho toh on 7 May.
In months and cities: Clock time at aur din on se aata hai, lekin place ke saath unke alag meanings ho sakte hain.
On, under and next to: Near ka matlab kareeb hota hai, next to usually seedhe bagal mein.
Ask a simple schedule question: What time exact clock time maangta hai, when date ya period bhi maang sakta hai.','in','Use in to describe living within the boundaries of a city.','Practice I live in Patna and I live in Delhi.','In indicates location within a place, especially a city or country.'),
('en','Where jagah ke liye aur when samay ke liye use karo. Is/are ko subject ke pehle rakho. Poora example: When is the garden project?','What time exact clock time maangta hai, when date ya period bhi maang sakta hai.','When','When asks about the time of an event, while Where asks about its location.','Practice When is the meeting? and Where is the meeting?','Use when for time questions and where for place questions.'),
('en','At for clock time: Exact clock time aur noon ke saath at use karo.
On days and dates: Day aur date ke saath on lagao, jaise on Monday aur on 7 May.
In months and cities: Bade time periods aur cities ke liye in use karo.
On, under and next to: On surface ka contact batata hai, under neeche aur next to bilkul paas.
Ask a simple schedule question: Where jagah ke liye aur when samay ke liye use karo. Is/are ko subject ke pehle rakho. Poora example: When is the garden project?','At for clock time: In the morning time period hai, lekin at night common fixed expression hai.
On days and dates: Month akela ho toh in May, full date ho toh on 7 May.
In months and cities: Clock time at aur din on se aata hai, lekin place ke saath unke alag meanings ho sakte hain.
On, under and next to: Near ka matlab kareeb hota hai, next to usually seedhe bagal mein.
Ask a simple schedule question: What time exact clock time maangta hai, when date ya period bhi maang sakta hai.','When','When asks about the time of an event, while Where asks about its location.','Practice When is the meeting? and Where is the meeting?','Use when for time questions and where for place questions.'),
('en','Ek countable cheez pehli baar introduce karte hue consonant sound se pehle a lagao. Poora example: Manav bought a shirt.','A/an letters se nahi, sound se decide hota hai. University ka sound y se shuru hai, isliye a university.','a','Use a before a singular countable noun starting with a consonant sound.','Compare a book with an apple.','Choose a or an based on the first sound, not just the written letter.'),
('en','Ek countable cheez pehli baar introduce karte hue consonant sound se pehle a lagao. Poora example: Jay bought a ticket.','A/an letters se nahi, sound se decide hota hai. University ka sound y se shuru hai, isliye a university.','a','Use a before a singular countable noun starting with a consonant sound.','Compare a book with an apple.','Choose a or an based on the first sound, not just the written letter.'),
('en','Day aur date ke saath on lagao, jaise on Monday aur on 7 May. Poora example: The class starts on 8 May.','Month akela ho toh in May, full date ho toh on 7 May.','on','Use on before a calendar date that includes a day and month.','Contrast on 7 May with in May.','On introduces days and dates; in introduces months without a day.'),
('en','Day aur date ke saath on lagao, jaise on Monday aur on 7 May. Poora example: The class starts on 18 May.','Month akela ho toh in May, full date ho toh on 7 May.','on','Use on before a calendar date that includes a day and month.','Contrast on 7 May with in May.','On introduces days and dates; in introduces months without a day.'),
('en','Common and proper nouns: Common noun ek category batata hai, jaise city. Proper noun exact naam batata hai, jaise Pune.
A before consonant sounds: Ek countable cheez pehli baar introduce karte hue consonant sound se pehle a lagao.
An before vowel sounds: Vowel sound se shuru hone wali ek countable cheez ke pehle an use karo.
Regular and irregular plurals: Zyada nouns ke plural mein s lagta hai. Agar word s, x, sh ya ch par khatam ho, aksar es lagta hai.
This, that, these, those: This/that ek cheez ke liye, these/those ek se zyada ke liye. This/these paas, that/those door. Poora example: Ria found an ant.','Common and proper nouns: Naam ka pehla letter capital hota hai, sentence ke beech mein bhi.
A before consonant sounds: A/an letters se nahi, sound se decide hota hai. University ka sound y se shuru hai, isliye a university.
An before vowel sounds: Hour mein h silent hai, isliye an hour.
Regular and irregular plurals: Child ka plural children aur person ka people hai. Unmein regular s mat jodo.
This, that, these, those: This is aur these are ki subject-verb matching bhi check karo.','an','Use an before a singular countable noun that starts with a vowel sound.','Compare an office with a shop.','An comes before a vowel sound; a comes before a consonant sound.'),
('en','At for clock time: Exact clock time aur noon ke saath at use karo.
On days and dates: Day aur date ke saath on lagao, jaise on Monday aur on 7 May.
In months and cities: Bade time periods aur cities ke liye in use karo.
On, under and next to: On surface ka contact batata hai, under neeche aur next to bilkul paas.
Ask a simple schedule question: Where jagah ke liye aur when samay ke liye use karo. Is/are ko subject ke pehle rakho. Poora example: Ria lives in Mysuru.','At for clock time: In the morning time period hai, lekin at night common fixed expression hai.
On days and dates: Month akela ho toh in May, full date ho toh on 7 May.
In months and cities: Clock time at aur din on se aata hai, lekin place ke saath unke alag meanings ho sakte hain.
On, under and next to: Near ka matlab kareeb hota hai, next to usually seedhe bagal mein.
Ask a simple schedule question: What time exact clock time maangta hai, when date ya period bhi maang sakta hai.','in','Use in to describe living within the boundaries of a city.','Practice I live in Patna and I live in Delhi.','In indicates location within a place, especially a city or country.'),
('en','Where jagah ke liye aur when samay ke liye use karo. Is/are ko subject ke pehle rakho. Poora example: When is the open library?','What time exact clock time maangta hai, when date ya period bhi maang sakta hai.','When','When asks about the time of an event, while Where asks about its location.','Practice When is the meeting? and Where is the meeting?','Use when for time questions and where for place questions.'),
('hi','लड़का अच्छा, लड़की अच्छी. कुछ adjectives jaise अच्छा agreement dikhate hain. Poora example: इंदौर में एक अच्छी लड़की है।','सुंदर aur साफ़ jaise kai adjectives ka form ling se nahi badalta.','अच्छी','‘लड़की’ स्त्रीलिंग एकवचन संज्ञा है, इसलिए उसका गुण बताने वाला शब्द ‘अच्छी’ होगा।','अच्छा लड़का और अच्छी लड़की बोलकर तुलना करें।','अच्छा जैसे बदलने वाले विशेषण संज्ञा के लिंग और वचन के अनुसार रूप बदलते हैं।'),
('hi','लड़का अच्छा, लड़की अच्छी. कुछ adjectives jaise अच्छा agreement dikhate hain. Poora example: रायपुर में एक अच्छी लड़की है।','सुंदर aur साफ़ jaise kai adjectives ka form ling se nahi badalta.','अच्छी','‘लड़की’ स्त्रीलिंग एकवचन संज्ञा है, इसलिए उसका गुण बताने वाला शब्द ‘अच्छी’ होगा।','अच्छा लड़का और अच्छी लड़की बोलकर तुलना करें।','अच्छा जैसे बदलने वाले विशेषण संज्ञा के लिंग और वचन के अनुसार रूप बदलते हैं।'),
('en','Common and proper nouns: Common noun ek category batata hai, jaise city. Proper noun exact naam batata hai, jaise Pune.
A before consonant sounds: Ek countable cheez pehli baar introduce karte hue consonant sound se pehle a lagao.
An before vowel sounds: Vowel sound se shuru hone wali ek countable cheez ke pehle an use karo.
Regular and irregular plurals: Zyada nouns ke plural mein s lagta hai. Agar word s, x, sh ya ch par khatam ho, aksar es lagta hai.
This, that, these, those: This/that ek cheez ke liye, these/those ek se zyada ke liye. This/these paas, that/those door. Poora example: Dev found an idea.','Common and proper nouns: Naam ka pehla letter capital hota hai, sentence ke beech mein bhi.
A before consonant sounds: A/an letters se nahi, sound se decide hota hai. University ka sound y se shuru hai, isliye a university.
An before vowel sounds: Hour mein h silent hai, isliye an hour.
Regular and irregular plurals: Child ka plural children aur person ka people hai. Unmein regular s mat jodo.
This, that, these, those: This is aur these are ki subject-verb matching bhi check karo.','an','Use an before a singular countable noun that starts with a vowel sound.','Compare an office with a shop.','An comes before a vowel sound; a comes before a consonant sound.'),
('en','At for clock time: Exact clock time aur noon ke saath at use karo.
On days and dates: Day aur date ke saath on lagao, jaise on Monday aur on 7 May.
In months and cities: Bade time periods aur cities ke liye in use karo.
On, under and next to: On surface ka contact batata hai, under neeche aur next to bilkul paas.
Ask a simple schedule question: Where jagah ke liye aur when samay ke liye use karo. Is/are ko subject ke pehle rakho. Poora example: When is the reading club?','At for clock time: In the morning time period hai, lekin at night common fixed expression hai.
On days and dates: Month akela ho toh in May, full date ho toh on 7 May.
In months and cities: Clock time at aur din on se aata hai, lekin place ke saath unke alag meanings ho sakte hain.
On, under and next to: Near ka matlab kareeb hota hai, next to usually seedhe bagal mein.
Ask a simple schedule question: What time exact clock time maangta hai, when date ya period bhi maang sakta hai.','When','When asks about the time of an event, while Where asks about its location.','Practice When is the meeting? and Where is the meeting?','Use when for time questions and where for place questions.')
) v(language,old_explanation,old_revision,answer,explanation,revision,note)
where b.published and b.source<>'gemini' and b.language=v.language and b.question->>'type'='fill'
 and b.question->>'explanation'=v.old_explanation and b.question->>'revision'=v.old_revision and b.solution->>'value'=v.answer
 and coalesce(trim(b.question->>'learning_note'),'')='';
commit;