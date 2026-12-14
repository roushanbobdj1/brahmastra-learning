begin;

alter table public.vocabulary add column curated boolean not null default false;

-- Keep learned/mastery state keyed by vocabulary word when a later edition reuses it.
alter table learning_private.daily_word_learning drop constraint daily_word_learning_word_id_fkey;
alter table learning_private.daily_word_learning add foreign key (word_id) references public.vocabulary(id);
alter table learning_private.shared_words drop constraint shared_words_word_id_key;
alter table learning_private.shared_words add unique (day,word_id);
create index shared_word_appearances on learning_private.shared_words(word_id,day desc);

-- A–Z glossary, 20 hand-written Hindi meanings per English initial.
insert into public.vocabulary(id,en,hi,example,level,curated)
values
('az-able','able','सक्षम','Practise the word in a sentence.','Foundation',true),
('az-absent','absent','अनुपस्थित','Practise the word in a sentence.','Foundation',true),
('az-accept','accept','स्वीकार करना','Practise the word in a sentence.','Foundation',true),
('az-accident','accident','दुर्घटना','Practise the word in a sentence.','Foundation',true),
('az-account','account','खाता','Practise the word in a sentence.','Foundation',true),
('az-accurate','accurate','सटीक','Practise the word in a sentence.','Foundation',true),
('az-achieve','achieve','प्राप्त करना','Practise the word in a sentence.','Foundation',true),
('az-across','across','आर-पार','Practise the word in a sentence.','Foundation',true),
('az-act','act','कार्य करना','Practise the word in a sentence.','Foundation',true),
('az-active','active','सक्रिय','Practise the word in a sentence.','Foundation',true),
('az-add','add','जोड़ना','Practise the word in a sentence.','Foundation',true),
('az-address','address','पता','Practise the word in a sentence.','Foundation',true),
('az-admit','admit','स्वीकार करना','Practise the word in a sentence.','Foundation',true),
('az-advice','advice','सलाह','Practise the word in a sentence.','Foundation',true),
('az-afraid','afraid','भयभीत','Practise the word in a sentence.','Foundation',true),
('az-agree','agree','सहमत होना','Practise the word in a sentence.','Foundation',true),
('az-ahead','ahead','आगे','Practise the word in a sentence.','Foundation',true),
('az-allow','allow','अनुमति देना','Practise the word in a sentence.','Foundation',true),
('az-almost','almost','लगभग','Practise the word in a sentence.','Foundation',true),
('az-amount','amount','मात्रा','Practise the word in a sentence.','Foundation',true),
('az-balance','balance','संतुलन','Practise the word in a sentence.','Foundation',true),
('az-band','band','पट्टी','Practise the word in a sentence.','Foundation',true),
('az-bank','bank','बैंक','Practise the word in a sentence.','Foundation',true),
('az-basic','basic','बुनियादी','Practise the word in a sentence.','Foundation',true),
('az-basket','basket','टोकरी','Practise the word in a sentence.','Foundation',true),
('az-battle','battle','लड़ाई','Practise the word in a sentence.','Foundation',true),
('az-beach','beach','समुद्र तट','Practise the word in a sentence.','Foundation',true),
('az-behave','behave','व्यवहार करना','Practise the word in a sentence.','Foundation',true),
('az-believe','believe','विश्वास करना','Practise the word in a sentence.','Foundation',true),
('az-below','below','नीचे','Practise the word in a sentence.','Foundation',true),
('az-benefit','benefit','लाभ','Practise the word in a sentence.','Foundation',true),
('az-beside','beside','बगल में','Practise the word in a sentence.','Foundation',true),
('az-beyond','beyond','परे','Practise the word in a sentence.','Foundation',true),
('az-bitter','bitter','कड़वा','Practise the word in a sentence.','Foundation',true),
('az-blank','blank','खाली','Practise the word in a sentence.','Foundation',true),
('az-blend','blend','मिलाना','Practise the word in a sentence.','Foundation',true),
('az-borrow','borrow','उधार लेना','Practise the word in a sentence.','Foundation',true),
('az-brave','brave','बहादुर','Practise the word in a sentence.','Foundation',true),
('az-brief','brief','संक्षिप्त','Practise the word in a sentence.','Foundation',true),
('az-build','build','निर्माण करना','Practise the word in a sentence.','Foundation',true),
('az-calm','calm','शांत','Practise the word in a sentence.','Foundation',true),
('az-cancel','cancel','रद्द करना','Practise the word in a sentence.','Foundation',true),
('az-capture','capture','पकड़ना','Practise the word in a sentence.','Foundation',true),
('az-careful','careful','सावधान','Practise the word in a sentence.','Foundation',true),
('az-carry','carry','ले जाना','Practise the word in a sentence.','Foundation',true),
('az-cause','cause','कारण','Practise the word in a sentence.','Foundation',true),
('az-certain','certain','निश्चित','Practise the word in a sentence.','Foundation',true),
('az-change','change','बदलाव','Practise the word in a sentence.','Foundation',true),
('az-choose','choose','चुनना','Practise the word in a sentence.','Foundation',true),
('az-circle','circle','वृत्त','Practise the word in a sentence.','Foundation',true),
('az-clear','clear','स्पष्ट','Practise the word in a sentence.','Foundation',true),
('az-collect','collect','इकट्ठा करना','Practise the word in a sentence.','Foundation',true),
('az-common','common','सामान्य','Practise the word in a sentence.','Foundation',true),
('az-compare','compare','तुलना करना','Practise the word in a sentence.','Foundation',true),
('az-complaint','complaint','शिकायत','Practise the word in a sentence.','Foundation',true),
('az-complete','complete','पूरा करना','Practise the word in a sentence.','Foundation',true),
('az-confirm','confirm','पुष्टि करना','Practise the word in a sentence.','Foundation',true),
('az-connect','connect','जोड़ना','Practise the word in a sentence.','Foundation',true),
('az-correct','correct','सही','Practise the word in a sentence.','Foundation',true),
('az-curious','curious','जिज्ञासु','Practise the word in a sentence.','Foundation',true),
('az-damage','damage','नुकसान','Practise the word in a sentence.','Foundation',true),
('az-danger','danger','खतरा','Practise the word in a sentence.','Foundation',true),
('az-decide','decide','निर्णय लेना','Practise the word in a sentence.','Foundation',true),
('az-declare','declare','घोषणा करना','Practise the word in a sentence.','Foundation',true),
('az-decline','decline','अस्वीकार करना','Practise the word in a sentence.','Foundation',true),
('az-delay','delay','देरी','Practise the word in a sentence.','Foundation',true),
('az-delight','delight','आनंद','Practise the word in a sentence.','Foundation',true),
('az-deliver','deliver','पहुँचाना','Practise the word in a sentence.','Foundation',true),
('az-demand','demand','माँग','Practise the word in a sentence.','Foundation',true),
('az-describe','describe','वर्णन करना','Practise the word in a sentence.','Foundation',true),
('az-design','design','रूपरेखा','Practise the word in a sentence.','Foundation',true),
('az-develop','develop','विकसित करना','Practise the word in a sentence.','Foundation',true),
('az-different','different','अलग','Practise the word in a sentence.','Foundation',true),
('az-direct','direct','सीधा','Practise the word in a sentence.','Foundation',true),
('az-discover','discover','खोज निकालना','Practise the word in a sentence.','Foundation',true),
('az-display','display','प्रदर्शित करना','Practise the word in a sentence.','Foundation',true),
('az-distance','distance','दूरी','Practise the word in a sentence.','Foundation',true),
('az-divide','divide','बाँटना','Practise the word in a sentence.','Foundation',true),
('az-donate','donate','दान करना','Practise the word in a sentence.','Foundation',true),
('az-doubt','doubt','संदेह','Practise the word in a sentence.','Foundation',true),
('az-eager','eager','उत्सुक','Practise the word in a sentence.','Foundation',true),
('az-early','early','जल्दी','Practise the word in a sentence.','Foundation',true),
('az-earn','earn','कमाना','Practise the word in a sentence.','Foundation',true),
('az-earth','earth','पृथ्वी','Practise the word in a sentence.','Foundation',true),
('az-ease','ease','आसानी','Practise the word in a sentence.','Foundation',true),
('az-echo','echo','प्रतिध्वनि','Practise the word in a sentence.','Foundation',true),
('az-effort','effort','प्रयास','Practise the word in a sentence.','Foundation',true),
('az-either','either','दोनों में से कोई एक','Practise the word in a sentence.','Foundation',true),
('az-elder','elder','बड़ा व्यक्ति','Practise the word in a sentence.','Foundation',true),
('az-empty','empty','खाली','Practise the word in a sentence.','Foundation',true),
('az-encourage','encourage','प्रोत्साहित करना','Practise the word in a sentence.','Foundation',true),
('az-energy','energy','ऊर्जा','Practise the word in a sentence.','Foundation',true),
('az-enough','enough','पर्याप्त','Practise the word in a sentence.','Foundation',true),
('az-enter','enter','प्रवेश करना','Practise the word in a sentence.','Foundation',true),
('az-equal','equal','समान','Practise the word in a sentence.','Foundation',true),
('az-escape','escape','बच निकलना','Practise the word in a sentence.','Foundation',true),
('az-event','event','घटना','Practise the word in a sentence.','Foundation',true),
('az-evidence','evidence','प्रमाण','Practise the word in a sentence.','Foundation',true),
('az-exact','exact','बिल्कुल सही','Practise the word in a sentence.','Foundation',true),
('az-explain','explain','समझाना','Practise the word in a sentence.','Foundation',true),
('az-fabric','fabric','कपड़ा','Practise the word in a sentence.','Foundation',true),
('az-fair','fair','निष्पक्ष','Practise the word in a sentence.','Foundation',true),
('az-faith','faith','आस्था','Practise the word in a sentence.','Foundation',true),
('az-familiar','familiar','परिचित','Practise the word in a sentence.','Foundation',true),
('az-famous','famous','प्रसिद्ध','Practise the word in a sentence.','Foundation',true),
('az-fault','fault','गलती','Practise the word in a sentence.','Foundation',true),
('az-favour','favour','उपकार','Practise the word in a sentence.','Foundation',true),
('az-feature','feature','विशेषता','Practise the word in a sentence.','Foundation',true),
('az-fence','fence','बाड़','Practise the word in a sentence.','Foundation',true),
('az-festival','festival','त्योहार','Practise the word in a sentence.','Foundation',true),
('az-fetch','fetch','लाना','Practise the word in a sentence.','Foundation',true),
('az-firm','firm','मज़बूत','Practise the word in a sentence.','Foundation',true),
('az-flavour','flavour','स्वाद','Practise the word in a sentence.','Foundation',true),
('az-flexible','flexible','लचीला','Practise the word in a sentence.','Foundation',true),
('az-float','float','तैरना','Practise the word in a sentence.','Foundation',true),
('az-focus','focus','ध्यान केंद्रित करना','Practise the word in a sentence.','Foundation',true),
('az-fold','fold','मोड़ना','Practise the word in a sentence.','Foundation',true),
('az-forgive','forgive','क्षमा करना','Practise the word in a sentence.','Foundation',true),
('az-freedom','freedom','स्वतंत्रता','Practise the word in a sentence.','Foundation',true),
('az-future','future','भविष्य','Practise the word in a sentence.','Foundation',true),
('az-gain','gain','प्राप्ति','Practise the word in a sentence.','Foundation',true),
('az-gather','gather','इकट्ठा करना','Practise the word in a sentence.','Foundation',true),
('az-generous','generous','उदार','Practise the word in a sentence.','Foundation',true),
('az-gentle','gentle','कोमल','Practise the word in a sentence.','Foundation',true),
('az-genuine','genuine','असली','Practise the word in a sentence.','Foundation',true),
('az-gift','gift','उपहार','Practise the word in a sentence.','Foundation',true),
('az-glance','glance','सरसरी नज़र','Practise the word in a sentence.','Foundation',true),
('az-globe','globe','पृथ्वी का मॉडल','Practise the word in a sentence.','Foundation',true),
('az-glow','glow','चमकना','Practise the word in a sentence.','Foundation',true),
('az-goal','goal','लक्ष्य','Practise the word in a sentence.','Foundation',true),
('az-goods','goods','सामान','Practise the word in a sentence.','Foundation',true),
('az-grace','grace','गरिमा','Practise the word in a sentence.','Foundation',true),
('az-grade','grade','श्रेणी','Practise the word in a sentence.','Foundation',true),
('az-gradual','gradual','क्रमिक','Practise the word in a sentence.','Foundation',true),
('az-grateful','grateful','आभारी','Practise the word in a sentence.','Foundation',true),
('az-greet','greet','अभिवादन करना','Practise the word in a sentence.','Foundation',true),
('az-grief','grief','शोक','Practise the word in a sentence.','Foundation',true),
('az-ground','ground','ज़मीन','Practise the word in a sentence.','Foundation',true),
('az-guard','guard','रक्षक','Practise the word in a sentence.','Foundation',true),
('az-guide','guide','मार्गदर्शक','Practise the word in a sentence.','Foundation',true),
('az-habit','habit','आदत','Practise the word in a sentence.','Foundation',true),
('az-handle','handle','संभालना','Practise the word in a sentence.','Foundation',true),
('az-hardly','hardly','मुश्किल से','Practise the word in a sentence.','Foundation',true),
('az-harvest','harvest','फसल','Practise the word in a sentence.','Foundation',true),
('az-healthy','healthy','स्वस्थ','Practise the word in a sentence.','Foundation',true),
('az-heavy','heavy','भारी','Practise the word in a sentence.','Foundation',true),
('az-height','height','ऊँचाई','Practise the word in a sentence.','Foundation',true),
('az-helpful','helpful','मददगार','Practise the word in a sentence.','Foundation',true),
('az-hesitate','hesitate','हिचकिचाना','Practise the word in a sentence.','Foundation',true),
('az-hide','hide','छिपाना','Practise the word in a sentence.','Foundation',true),
('az-hire','hire','काम पर रखना','Practise the word in a sentence.','Foundation',true),
('az-honest','honest','ईमानदार','Practise the word in a sentence.','Foundation',true),
('az-honour','honour','सम्मान','Practise the word in a sentence.','Foundation',true),
('az-hope','hope','आशा','Practise the word in a sentence.','Foundation',true),
('az-host','host','मेज़बान','Practise the word in a sentence.','Foundation',true),
('az-humble','humble','विनम्र','Practise the word in a sentence.','Foundation',true),
('az-humid','humid','नम','Practise the word in a sentence.','Foundation',true),
('az-hunger','hunger','भूख','Practise the word in a sentence.','Foundation',true),
('az-hurry','hurry','जल्दी करना','Practise the word in a sentence.','Foundation',true),
('az-hurt','hurt','चोट पहुँचाना','Practise the word in a sentence.','Foundation',true),
('az-idea','idea','विचार','Practise the word in a sentence.','Foundation',true),
('az-identify','identify','पहचानना','Practise the word in a sentence.','Foundation',true),
('az-idle','idle','निष्क्रिय','Practise the word in a sentence.','Foundation',true),
('az-ignore','ignore','अनदेखा करना','Practise the word in a sentence.','Foundation',true),
('az-image','image','छवि','Practise the word in a sentence.','Foundation',true),
('az-imagine','imagine','कल्पना करना','Practise the word in a sentence.','Foundation',true),
('az-improve','improve','सुधारना','Practise the word in a sentence.','Foundation',true),
('az-include','include','शामिल करना','Practise the word in a sentence.','Foundation',true),
('az-income','income','आय','Practise the word in a sentence.','Foundation',true),
('az-increase','increase','बढ़ाना','Practise the word in a sentence.','Foundation',true),
('az-indeed','indeed','वास्तव में','Practise the word in a sentence.','Foundation',true),
('az-inform','inform','सूचित करना','Practise the word in a sentence.','Foundation',true),
('az-injury','injury','चोट','Practise the word in a sentence.','Foundation',true),
('az-inner','inner','भीतरी','Practise the word in a sentence.','Foundation',true),
('az-insist','insist','ज़ोर देना','Practise the word in a sentence.','Foundation',true),
('az-intend','intend','इरादा रखना','Practise the word in a sentence.','Foundation',true),
('az-invite','invite','निमंत्रण देना','Practise the word in a sentence.','Foundation',true),
('az-issue','issue','मुद्दा','Practise the word in a sentence.','Foundation',true),
('az-item','item','वस्तु','Practise the word in a sentence.','Foundation',true),
('az-itself','itself','स्वयं','Practise the word in a sentence.','Foundation',true),
('az-jacket','jacket','जैकेट','Practise the word in a sentence.','Foundation',true),
('az-jail','jail','कारागार','Practise the word in a sentence.','Foundation',true),
('az-jam','jam','जाम','Practise the word in a sentence.','Foundation',true),
('az-jar','jar','मर्तबान','Practise the word in a sentence.','Foundation',true),
('az-jaw','jaw','जबड़ा','Practise the word in a sentence.','Foundation',true),
('az-jealous','jealous','ईर्ष्यालु','Practise the word in a sentence.','Foundation',true),
('az-jeans','jeans','जीन्स','Practise the word in a sentence.','Foundation',true),
('az-jelly','jelly','जेली','Practise the word in a sentence.','Foundation',true),
('az-jewel','jewel','रत्न','Practise the word in a sentence.','Foundation',true),
('az-jigsaw','jigsaw','चित्र पहेली','Practise the word in a sentence.','Foundation',true),
('az-job','job','नौकरी','Practise the word in a sentence.','Foundation',true),
('az-join','join','जुड़ना','Practise the word in a sentence.','Foundation',true),
('az-joint','joint','जोड़','Practise the word in a sentence.','Foundation',true),
('az-joke','joke','मज़ाक','Practise the word in a sentence.','Foundation',true),
('az-journal','journal','पत्रिका','Practise the word in a sentence.','Foundation',true),
('az-journey','journey','यात्रा','Practise the word in a sentence.','Foundation',true),
('az-joy','joy','आनंद','Practise the word in a sentence.','Foundation',true),
('az-judge','judge','न्यायाधीश','Practise the word in a sentence.','Foundation',true),
('az-juice','juice','रस','Practise the word in a sentence.','Foundation',true),
('az-justice','justice','न्याय','Practise the word in a sentence.','Foundation',true),
('az-keen','keen','उत्सुक','Practise the word in a sentence.','Foundation',true),
('az-keep','keep','रखना','Practise the word in a sentence.','Foundation',true),
('az-kernel','kernel','दाने का भीतरी भाग','Practise the word in a sentence.','Foundation',true),
('az-kettle','kettle','केतली','Practise the word in a sentence.','Foundation',true),
('az-key','key','चाबी','Practise the word in a sentence.','Foundation',true),
('az-keyboard','keyboard','कुंजीपटल','Practise the word in a sentence.','Foundation',true),
('az-kick','kick','लात मारना','Practise the word in a sentence.','Foundation',true),
('az-kidney','kidney','गुर्दा','Practise the word in a sentence.','Foundation',true),
('az-kind','kind','दयालु','Practise the word in a sentence.','Foundation',true),
('az-king','king','राजा','Practise the word in a sentence.','Foundation',true),
('az-kingdom','kingdom','राज्य','Practise the word in a sentence.','Foundation',true),
('az-kit','kit','उपकरणों का सेट','Practise the word in a sentence.','Foundation',true),
('az-kitchen','kitchen','रसोई','Practise the word in a sentence.','Foundation',true),
('az-kite','kite','पतंग','Practise the word in a sentence.','Foundation',true),
('az-knee','knee','घुटना','Practise the word in a sentence.','Foundation',true),
('az-kneel','kneel','घुटने टेकना','Practise the word in a sentence.','Foundation',true),
('az-knife','knife','चाकू','Practise the word in a sentence.','Foundation',true),
('az-knock','knock','खटखटाना','Practise the word in a sentence.','Foundation',true),
('az-knot','knot','गाँठ','Practise the word in a sentence.','Foundation',true),
('az-knowledge','knowledge','ज्ञान','Practise the word in a sentence.','Foundation',true),
('az-label','label','नाम-पट्टी','Practise the word in a sentence.','Foundation',true),
('az-labour','labour','श्रम','Practise the word in a sentence.','Foundation',true),
('az-lack','lack','कमी','Practise the word in a sentence.','Foundation',true),
('az-ladder','ladder','सीढ़ी','Practise the word in a sentence.','Foundation',true),
('az-land','land','भूमि','Practise the word in a sentence.','Foundation',true),
('az-language','language','भाषा','Practise the word in a sentence.','Foundation',true),
('az-lately','lately','हाल में','Practise the word in a sentence.','Foundation',true),
('az-laugh','laugh','हँसना','Practise the word in a sentence.','Foundation',true),
('az-law','law','कानून','Practise the word in a sentence.','Foundation',true),
('az-lead','lead','नेतृत्व करना','Practise the word in a sentence.','Foundation',true),
('az-leaf','leaf','पत्ता','Practise the word in a sentence.','Foundation',true),
('az-learn','learn','सीखना','Practise the word in a sentence.','Foundation',true),
('az-leave','leave','छोड़ना','Practise the word in a sentence.','Foundation',true),
('az-lend','lend','उधार देना','Practise the word in a sentence.','Foundation',true),
('az-length','length','लंबाई','Practise the word in a sentence.','Foundation',true),
('az-lesson','lesson','पाठ','Practise the word in a sentence.','Foundation',true),
('az-level','level','स्तर','Practise the word in a sentence.','Foundation',true),
('az-liberty','liberty','स्वतंत्रता','Practise the word in a sentence.','Foundation',true),
('az-limit','limit','सीमा','Practise the word in a sentence.','Foundation',true),
('az-lively','lively','जीवंत','Practise the word in a sentence.','Foundation',true),
('az-magic','magic','जादू','Practise the word in a sentence.','Foundation',true),
('az-main','main','मुख्य','Practise the word in a sentence.','Foundation',true),
('az-manage','manage','प्रबंध करना','Practise the word in a sentence.','Foundation',true),
('az-manner','manner','तरीका','Practise the word in a sentence.','Foundation',true),
('az-map','map','नक्शा','Practise the word in a sentence.','Foundation',true),
('az-market','market','बाज़ार','Practise the word in a sentence.','Foundation',true),
('az-matter','matter','मामला','Practise the word in a sentence.','Foundation',true),
('az-measure','measure','मापना','Practise the word in a sentence.','Foundation',true),
('az-mention','mention','उल्लेख करना','Practise the word in a sentence.','Foundation',true),
('az-message','message','संदेश','Practise the word in a sentence.','Foundation',true),
('az-method','method','विधि','Practise the word in a sentence.','Foundation',true),
('az-mild','mild','हल्का','Practise the word in a sentence.','Foundation',true),
('az-mind','mind','मन','Practise the word in a sentence.','Foundation',true),
('az-minute','minute','मिनट','Practise the word in a sentence.','Foundation',true),
('az-mistake','mistake','गलती','Practise the word in a sentence.','Foundation',true),
('az-mix','mix','मिलाना','Practise the word in a sentence.','Foundation',true),
('az-model','model','नमूना','Practise the word in a sentence.','Foundation',true),
('az-moist','moist','नम','Practise the word in a sentence.','Foundation',true),
('az-motion','motion','गति','Practise the word in a sentence.','Foundation',true),
('az-mystery','mystery','रहस्य','Practise the word in a sentence.','Foundation',true),
('az-narrow','narrow','सँकरा','Practise the word in a sentence.','Foundation',true),
('az-nation','nation','राष्ट्र','Practise the word in a sentence.','Foundation',true),
('az-native','native','मूल निवासी','Practise the word in a sentence.','Foundation',true),
('az-natural','natural','प्राकृतिक','Practise the word in a sentence.','Foundation',true),
('az-nearby','nearby','आस-पास','Practise the word in a sentence.','Foundation',true),
('az-neat','neat','साफ़-सुथरा','Practise the word in a sentence.','Foundation',true),
('az-necessary','necessary','आवश्यक','Practise the word in a sentence.','Foundation',true),
('az-neck','neck','गर्दन','Practise the word in a sentence.','Foundation',true),
('az-need','need','ज़रूरत','Practise the word in a sentence.','Foundation',true),
('az-negative','negative','नकारात्मक','Practise the word in a sentence.','Foundation',true),
('az-neighbour','neighbour','पड़ोसी','Practise the word in a sentence.','Foundation',true),
('az-nerve','nerve','तंत्रिका','Practise the word in a sentence.','Foundation',true),
('az-nest','nest','घोंसला','Practise the word in a sentence.','Foundation',true),
('az-network','network','संजाल','Practise the word in a sentence.','Foundation',true),
('az-never','never','कभी नहीं','Practise the word in a sentence.','Foundation',true),
('az-noble','noble','उदार चरित्र वाला','Practise the word in a sentence.','Foundation',true),
('az-noise','noise','शोर','Practise the word in a sentence.','Foundation',true),
('az-normal','normal','सामान्य','Practise the word in a sentence.','Foundation',true),
('az-notice','notice','सूचना','Practise the word in a sentence.','Foundation',true),
('az-nurture','nurture','पालन-पोषण करना','Practise the word in a sentence.','Foundation',true),
('az-obey','obey','पालन करना','Practise the word in a sentence.','Foundation',true),
('az-object','object','वस्तु','Practise the word in a sentence.','Foundation',true),
('az-observe','observe','ध्यान से देखना','Practise the word in a sentence.','Foundation',true),
('az-obtain','obtain','प्राप्त करना','Practise the word in a sentence.','Foundation',true),
('az-obvious','obvious','स्पष्ट','Practise the word in a sentence.','Foundation',true),
('az-occasion','occasion','अवसर','Practise the word in a sentence.','Foundation',true),
('az-occur','occur','घटित होना','Practise the word in a sentence.','Foundation',true),
('az-ocean','ocean','महासागर','Practise the word in a sentence.','Foundation',true),
('az-offer','offer','प्रस्ताव देना','Practise the word in a sentence.','Foundation',true),
('az-office','office','कार्यालय','Practise the word in a sentence.','Foundation',true),
('az-often','often','अक्सर','Practise the word in a sentence.','Foundation',true),
('az-omit','omit','छोड़ देना','Practise the word in a sentence.','Foundation',true),
('az-once','once','एक बार','Practise the word in a sentence.','Foundation',true),
('az-ongoing','ongoing','जारी','Practise the word in a sentence.','Foundation',true),
('az-open','open','खुला','Practise the word in a sentence.','Foundation',true),
('az-opinion','opinion','राय','Practise the word in a sentence.','Foundation',true),
('az-oppose','oppose','विरोध करना','Practise the word in a sentence.','Foundation',true),
('az-order','order','क्रम','Practise the word in a sentence.','Foundation',true),
('az-origin','origin','उत्पत्ति','Practise the word in a sentence.','Foundation',true),
('az-outcome','outcome','परिणाम','Practise the word in a sentence.','Foundation',true),
('az-pace','pace','गति','Practise the word in a sentence.','Foundation',true),
('az-pack','pack','सामान बाँधना','Practise the word in a sentence.','Foundation',true),
('az-page','page','पृष्ठ','Practise the word in a sentence.','Foundation',true),
('az-pain','pain','दर्द','Practise the word in a sentence.','Foundation',true),
('az-pardon','pardon','क्षमा','Practise the word in a sentence.','Foundation',true),
('az-part','part','भाग','Practise the word in a sentence.','Foundation',true),
('az-patient','patient','धैर्यवान','Practise the word in a sentence.','Foundation',true),
('az-pattern','pattern','ढाँचा','Practise the word in a sentence.','Foundation',true),
('az-peace','peace','शांति','Practise the word in a sentence.','Foundation',true),
('az-perform','perform','कर दिखाना','Practise the word in a sentence.','Foundation',true),
('az-permit','permit','अनुमति देना','Practise the word in a sentence.','Foundation',true),
('az-plain','plain','सादा','Practise the word in a sentence.','Foundation',true),
('az-plan','plan','योजना','Practise the word in a sentence.','Foundation',true),
('az-polite','polite','विनम्र','Practise the word in a sentence.','Foundation',true),
('az-popular','popular','लोकप्रिय','Practise the word in a sentence.','Foundation',true),
('az-prepare','prepare','तैयार करना','Practise the word in a sentence.','Foundation',true),
('az-prevent','prevent','रोकना','Practise the word in a sentence.','Foundation',true),
('az-process','process','प्रक्रिया','Practise the word in a sentence.','Foundation',true),
('az-promise','promise','वादा','Practise the word in a sentence.','Foundation',true),
('az-purpose','purpose','उद्देश्य','Practise the word in a sentence.','Foundation',true),
('az-quadrant','quadrant','चतुर्थांश','Practise the word in a sentence.','Foundation',true),
('az-quadrilateral','quadrilateral','चतुर्भुज','Practise the word in a sentence.','Foundation',true),
('az-quadruped','quadruped','चार पैरों वाला प्राणी','Practise the word in a sentence.','Foundation',true),
('az-quail','quail','बटेर','Practise the word in a sentence.','Foundation',true),
('az-quake','quake','काँपना','Practise the word in a sentence.','Foundation',true),
('az-qualify','qualify','योग्य ठहरना','Practise the word in a sentence.','Foundation',true),
('az-quality','quality','गुणवत्ता','Practise the word in a sentence.','Foundation',true),
('az-quantity','quantity','मात्रा','Practise the word in a sentence.','Foundation',true),
('az-quarantine','quarantine','संक्रमण से बचाव के लिए अलगाव','Practise the word in a sentence.','Foundation',true),
('az-quarrel','quarrel','झगड़ा','Practise the word in a sentence.','Foundation',true),
('az-quarry','quarry','पत्थर की खदान','Practise the word in a sentence.','Foundation',true),
('az-quarter','quarter','चौथाई','Practise the word in a sentence.','Foundation',true),
('az-quartz','quartz','स्फटिक','Practise the word in a sentence.','Foundation',true),
('az-queen','queen','रानी','Practise the word in a sentence.','Foundation',true),
('az-query','query','प्रश्न','Practise the word in a sentence.','Foundation',true),
('az-quest','quest','खोज','Practise the word in a sentence.','Foundation',true),
('az-queue','queue','कतार','Practise the word in a sentence.','Foundation',true),
('az-quick','quick','तेज़','Practise the word in a sentence.','Foundation',true),
('az-quiet','quiet','शांत','Practise the word in a sentence.','Foundation',true),
('az-quote','quote','उद्धरण देना','Practise the word in a sentence.','Foundation',true),
('az-race','race','दौड़','Practise the word in a sentence.','Foundation',true),
('az-raise','raise','ऊपर उठाना','Practise the word in a sentence.','Foundation',true),
('az-range','range','दायरा','Practise the word in a sentence.','Foundation',true),
('az-rare','rare','दुर्लभ','Practise the word in a sentence.','Foundation',true),
('az-reach','reach','पहुँचना','Practise the word in a sentence.','Foundation',true),
('az-react','react','प्रतिक्रिया देना','Practise the word in a sentence.','Foundation',true),
('az-ready','ready','तैयार','Practise the word in a sentence.','Foundation',true),
('az-reason','reason','कारण','Practise the word in a sentence.','Foundation',true),
('az-recall','recall','याद करना','Practise the word in a sentence.','Foundation',true),
('az-receive','receive','प्राप्त करना','Practise the word in a sentence.','Foundation',true),
('az-record','record','अभिलेख','Practise the word in a sentence.','Foundation',true),
('az-reduce','reduce','कम करना','Practise the word in a sentence.','Foundation',true),
('az-reflect','reflect','विचार करना','Practise the word in a sentence.','Foundation',true),
('az-refuse','refuse','इनकार करना','Practise the word in a sentence.','Foundation',true),
('az-relax','relax','आराम करना','Practise the word in a sentence.','Foundation',true),
('az-remove','remove','हटाना','Practise the word in a sentence.','Foundation',true),
('az-repair','repair','मरम्मत करना','Practise the word in a sentence.','Foundation',true),
('az-reply','reply','उत्तर देना','Practise the word in a sentence.','Foundation',true),
('az-request','request','अनुरोध','Practise the word in a sentence.','Foundation',true),
('az-reward','reward','पुरस्कार','Practise the word in a sentence.','Foundation',true),
('az-safe','safe','सुरक्षित','Practise the word in a sentence.','Foundation',true),
('az-satisfy','satisfy','संतुष्ट करना','Practise the word in a sentence.','Foundation',true),
('az-save','save','बचाना','Practise the word in a sentence.','Foundation',true),
('az-scale','scale','पैमाना','Practise the word in a sentence.','Foundation',true),
('az-search','search','खोज करना','Practise the word in a sentence.','Foundation',true),
('az-secret','secret','रहस्य','Practise the word in a sentence.','Foundation',true),
('az-select','select','चुनना','Practise the word in a sentence.','Foundation',true),
('az-sense','sense','अनुभूति','Practise the word in a sentence.','Foundation',true),
('az-separate','separate','अलग करना','Practise the word in a sentence.','Foundation',true),
('az-serve','serve','सेवा करना','Practise the word in a sentence.','Foundation',true),
('az-share','share','साझा करना','Practise the word in a sentence.','Foundation',true),
('az-silent','silent','मौन','Practise the word in a sentence.','Foundation',true),
('az-similar','similar','समान','Practise the word in a sentence.','Foundation',true),
('az-simple','simple','सरल','Practise the word in a sentence.','Foundation',true),
('az-skill','skill','कौशल','Practise the word in a sentence.','Foundation',true),
('az-solve','solve','हल करना','Practise the word in a sentence.','Foundation',true),
('az-source','source','स्रोत','Practise the word in a sentence.','Foundation',true),
('az-steady','steady','स्थिर','Practise the word in a sentence.','Foundation',true),
('az-strength','strength','शक्ति','Practise the word in a sentence.','Foundation',true),
('az-support','support','सहायता','Practise the word in a sentence.','Foundation',true),
('az-table','table','मेज़','Practise the word in a sentence.','Foundation',true),
('az-talent','talent','प्रतिभा','Practise the word in a sentence.','Foundation',true),
('az-target','target','लक्ष्य','Practise the word in a sentence.','Foundation',true),
('az-task','task','कार्य','Practise the word in a sentence.','Foundation',true),
('az-taste','taste','स्वाद','Practise the word in a sentence.','Foundation',true),
('az-teach','teach','सिखाना','Practise the word in a sentence.','Foundation',true),
('az-team','team','दल','Practise the word in a sentence.','Foundation',true),
('az-temper','temper','मिज़ाज','Practise the word in a sentence.','Foundation',true),
('az-temporary','temporary','अस्थायी','Practise the word in a sentence.','Foundation',true),
('az-tender','tender','कोमल','Practise the word in a sentence.','Foundation',true),
('az-thank','thank','धन्यवाद देना','Practise the word in a sentence.','Foundation',true),
('az-thick','thick','मोटा','Practise the word in a sentence.','Foundation',true),
('az-thought','thought','विचार','Practise the word in a sentence.','Foundation',true),
('az-threat','threat','धमकी','Practise the word in a sentence.','Foundation',true),
('az-tidy','tidy','सुव्यवस्थित','Practise the word in a sentence.','Foundation',true),
('az-tip','tip','सुझाव','Practise the word in a sentence.','Foundation',true),
('az-trace','trace','सुराग','Practise the word in a sentence.','Foundation',true),
('az-train','train','प्रशिक्षित करना','Practise the word in a sentence.','Foundation',true),
('az-trust','trust','विश्वास','Practise the word in a sentence.','Foundation',true),
('az-truth','truth','सत्य','Practise the word in a sentence.','Foundation',true),
('az-unable','unable','असमर्थ','Practise the word in a sentence.','Foundation',true),
('az-unaware','unaware','अनजान','Practise the word in a sentence.','Foundation',true),
('az-uncertain','uncertain','अनिश्चित','Practise the word in a sentence.','Foundation',true),
('az-uncover','uncover','उजागर करना','Practise the word in a sentence.','Foundation',true),
('az-under','under','नीचे','Practise the word in a sentence.','Foundation',true),
('az-understand','understand','समझना','Practise the word in a sentence.','Foundation',true),
('az-undo','undo','पूर्ववत करना','Practise the word in a sentence.','Foundation',true),
('az-unfair','unfair','अनुचित','Practise the word in a sentence.','Foundation',true),
('az-unfold','unfold','खोलना','Practise the word in a sentence.','Foundation',true),
('az-unique','unique','अद्वितीय','Practise the word in a sentence.','Foundation',true),
('az-unit','unit','इकाई','Practise the word in a sentence.','Foundation',true),
('az-unite','unite','एकजुट करना','Practise the word in a sentence.','Foundation',true),
('az-universal','universal','सार्वभौमिक','Practise the word in a sentence.','Foundation',true),
('az-unless','unless','जब तक कि नहीं','Practise the word in a sentence.','Foundation',true),
('az-unlike','unlike','से अलग','Practise the word in a sentence.','Foundation',true),
('az-unlock','unlock','ताला खोलना','Practise the word in a sentence.','Foundation',true),
('az-update','update','अद्यतन करना','Practise the word in a sentence.','Foundation',true),
('az-urge','urge','आग्रह करना','Practise the word in a sentence.','Foundation',true),
('az-useful','useful','उपयोगी','Practise the word in a sentence.','Foundation',true),
('az-usual','usual','सामान्य','Practise the word in a sentence.','Foundation',true),
('az-vacant','vacant','खाली','Practise the word in a sentence.','Foundation',true),
('az-valid','valid','वैध','Practise the word in a sentence.','Foundation',true),
('az-valley','valley','घाटी','Practise the word in a sentence.','Foundation',true),
('az-value','value','मूल्य','Practise the word in a sentence.','Foundation',true),
('az-vanish','vanish','गायब होना','Practise the word in a sentence.','Foundation',true),
('az-variety','variety','विविधता','Practise the word in a sentence.','Foundation',true),
('az-vast','vast','विशाल','Practise the word in a sentence.','Foundation',true),
('az-vehicle','vehicle','वाहन','Practise the word in a sentence.','Foundation',true),
('az-venture','venture','जोखिम भरा उपक्रम','Practise the word in a sentence.','Foundation',true),
('az-verify','verify','सत्यापित करना','Practise the word in a sentence.','Foundation',true),
('az-version','version','संस्करण','Practise the word in a sentence.','Foundation',true),
('az-victory','victory','जीत','Practise the word in a sentence.','Foundation',true),
('az-view','view','दृश्य','Practise the word in a sentence.','Foundation',true),
('az-village','village','गाँव','Practise the word in a sentence.','Foundation',true),
('az-visible','visible','दिखाई देने वाला','Practise the word in a sentence.','Foundation',true),
('az-visit','visit','मुलाक़ात करना','Practise the word in a sentence.','Foundation',true),
('az-vital','vital','अत्यंत आवश्यक','Practise the word in a sentence.','Foundation',true),
('az-voice','voice','आवाज़','Practise the word in a sentence.','Foundation',true),
('az-volume','volume','आयतन','Practise the word in a sentence.','Foundation',true),
('az-volunteer','volunteer','स्वयंसेवक','Practise the word in a sentence.','Foundation',true),
('az-wait','wait','प्रतीक्षा करना','Practise the word in a sentence.','Foundation',true),
('az-walk','walk','चलना','Practise the word in a sentence.','Foundation',true),
('az-wander','wander','भटकना','Practise the word in a sentence.','Foundation',true),
('az-warm','warm','गर्म','Practise the word in a sentence.','Foundation',true),
('az-warn','warn','चेतावनी देना','Practise the word in a sentence.','Foundation',true),
('az-waste','waste','बर्बाद करना','Practise the word in a sentence.','Foundation',true),
('az-watch','watch','देखना','Practise the word in a sentence.','Foundation',true),
('az-water','water','पानी','Practise the word in a sentence.','Foundation',true),
('az-weak','weak','कमज़ोर','Practise the word in a sentence.','Foundation',true),
('az-wealth','wealth','संपत्ति','Practise the word in a sentence.','Foundation',true),
('az-weather','weather','मौसम','Practise the word in a sentence.','Foundation',true),
('az-week','week','सप्ताह','Practise the word in a sentence.','Foundation',true),
('az-weigh','weigh','तौलना','Practise the word in a sentence.','Foundation',true),
('az-welcome','welcome','स्वागत करना','Practise the word in a sentence.','Foundation',true),
('az-whisper','whisper','फुसफुसाना','Practise the word in a sentence.','Foundation',true),
('az-wide','wide','चौड़ा','Practise the word in a sentence.','Foundation',true),
('az-wisdom','wisdom','बुद्धिमत्ता','Practise the word in a sentence.','Foundation',true),
('az-wish','wish','इच्छा','Practise the word in a sentence.','Foundation',true),
('az-wonder','wonder','आश्चर्य','Practise the word in a sentence.','Foundation',true),
('az-worry','worry','चिंता करना','Practise the word in a sentence.','Foundation',true),
('az-x-axis','x-axis','क्षैतिज अक्ष','Practise the word in a sentence.','Foundation',true),
('az-x-coordinate','x-coordinate','क्षैतिज निर्देशांक','Practise the word in a sentence.','Foundation',true),
('az-x-intercept','x-intercept','क्षैतिज अक्ष पर प्रतिच्छेद','Practise the word in a sentence.','Foundation',true),
('az-x-ray','x-ray','एक्स-किरण','Practise the word in a sentence.','Foundation',true),
('az-x-ray-tube','x-ray tube','एक्स-किरण नली','Practise the word in a sentence.','Foundation',true),
('az-xenon','xenon','ज़ीनॉन निष्क्रिय गैस','Practise the word in a sentence.','Foundation',true),
('az-xenophobia','xenophobia','विदेशियों के प्रति भय या घृणा','Practise the word in a sentence.','Foundation',true),
('az-xenograft','xenograft','एक प्रजाति से दूसरी में ऊतक प्रत्यारोपण','Practise the word in a sentence.','Foundation',true),
('az-xenophile','xenophile','विदेशी संस्कृतियों में रुचि रखने वाला व्यक्ति','Practise the word in a sentence.','Foundation',true),
('az-xenobiotic','xenobiotic','जीव के लिए बाहरी रासायनिक पदार्थ','Practise the word in a sentence.','Foundation',true),
('az-xerophyte','xerophyte','शुष्क स्थान में उगने वाला पौधा','Practise the word in a sentence.','Foundation',true),
('az-xerosis','xerosis','त्वचा का असामान्य सूखापन','Practise the word in a sentence.','Foundation',true),
('az-xerostomia','xerostomia','मुँह का असामान्य सूखापन','Practise the word in a sentence.','Foundation',true),
('az-xylem','xylem','पौधे में जल ले जाने वाला ऊतक','Practise the word in a sentence.','Foundation',true),
('az-xylitol','xylitol','एक प्रकार का मिठास देने वाला पदार्थ','Practise the word in a sentence.','Foundation',true),
('az-xylophone','xylophone','लकड़ी की पट्टियों वाला वाद्ययंत्र','Practise the word in a sentence.','Foundation',true),
('az-xylography','xylography','लकड़ी की छपाई की कला','Practise the word in a sentence.','Foundation',true),
('az-xylene','xylene','एक सुगंधित कार्बनिक विलायक','Practise the word in a sentence.','Foundation',true),
('az-xanthan-gum','xanthan gum','खाद्य पदार्थ गाढ़ा करने वाला गोंद','Practise the word in a sentence.','Foundation',true),
('az-xanthophyll','xanthophyll','पत्तियों का पीला वर्णक','Practise the word in a sentence.','Foundation',true),
('az-yacht','yacht','मनोरंजन की नौका','Practise the word in a sentence.','Foundation',true),
('az-yak','yak','याक','Practise the word in a sentence.','Foundation',true),
('az-yard','yard','गज़','Practise the word in a sentence.','Foundation',true),
('az-yardstick','yardstick','मापदंड','Practise the word in a sentence.','Foundation',true),
('az-yarn','yarn','सूत','Practise the word in a sentence.','Foundation',true),
('az-yawn','yawn','जम्हाई लेना','Practise the word in a sentence.','Foundation',true),
('az-year','year','वर्ष','Practise the word in a sentence.','Foundation',true),
('az-yearbook','yearbook','वार्षिक स्मारिका','Practise the word in a sentence.','Foundation',true),
('az-yearly','yearly','वार्षिक','Practise the word in a sentence.','Foundation',true),
('az-yearn','yearn','तरसना','Practise the word in a sentence.','Foundation',true),
('az-yeast','yeast','खमीर','Practise the word in a sentence.','Foundation',true),
('az-yell','yell','चिल्लाना','Practise the word in a sentence.','Foundation',true),
('az-yellow','yellow','पीला','Practise the word in a sentence.','Foundation',true),
('az-yesterday','yesterday','बीता हुआ कल','Practise the word in a sentence.','Foundation',true),
('az-yet','yet','अभी तक','Practise the word in a sentence.','Foundation',true),
('az-yield','yield','उपज देना','Practise the word in a sentence.','Foundation',true),
('az-yoga','yoga','योग','Practise the word in a sentence.','Foundation',true),
('az-yogurt','yogurt','दही','Practise the word in a sentence.','Foundation',true),
('az-yolk','yolk','अंडे की ज़र्दी','Practise the word in a sentence.','Foundation',true),
('az-youth','youth','युवावस्था','Practise the word in a sentence.','Foundation',true),
('az-zany','zany','अनोखे ढंग से मज़ेदार','Practise the word in a sentence.','Foundation',true),
('az-zeal','zeal','उत्साह','Practise the word in a sentence.','Foundation',true),
('az-zealous','zealous','जोशीला','Practise the word in a sentence.','Foundation',true),
('az-zebra','zebra','ज़ेबरा','Practise the word in a sentence.','Foundation',true),
('az-zebra-crossing','zebra crossing','पैदल यात्री पारपथ','Practise the word in a sentence.','Foundation',true),
('az-zenith','zenith','शिखर','Practise the word in a sentence.','Foundation',true),
('az-zero','zero','शून्य','Practise the word in a sentence.','Foundation',true),
('az-zest','zest','उमंग','Practise the word in a sentence.','Foundation',true),
('az-zigzag','zigzag','टेढ़ा-मेढ़ा','Practise the word in a sentence.','Foundation',true),
('az-zinc','zinc','जस्ता','Practise the word in a sentence.','Foundation',true),
('az-zip','zip','चेन बंद करना','Practise the word in a sentence.','Foundation',true),
('az-zipper','zipper','कपड़ों की ज़िप','Practise the word in a sentence.','Foundation',true),
('az-zodiac','zodiac','राशिचक्र','Practise the word in a sentence.','Foundation',true),
('az-zombie','zombie','काल्पनिक चलता-फिरता मृत जीव','Practise the word in a sentence.','Foundation',true),
('az-zone','zone','क्षेत्र','Practise the word in a sentence.','Foundation',true),
('az-zoning','zoning','क्षेत्रों के उपयोग का नियमन','Practise the word in a sentence.','Foundation',true),
('az-zoo','zoo','चिड़ियाघर','Practise the word in a sentence.','Foundation',true),
('az-zoology','zoology','प्राणिविज्ञान','Practise the word in a sentence.','Foundation',true),
('az-zoom','zoom','तेज़ी से बढ़ना','Practise the word in a sentence.','Foundation',true),
('az-zucchini','zucchini','तोरी जैसी एक सब्ज़ी','Practise the word in a sentence.','Foundation',true)
on conflict (lower(en)) do update set curated=true;



create function learning_private.question_fingerprint(value text)
returns text language sql immutable strict set search_path=''
as $$ select nullif(regexp_replace(normalize(lower(value),NFC),'[[:punct:][:space:]‘’“”–—…।॥]','','g'),'') $$;

create index generated_prompt_practice on learning_private.practice_bank(learning_private.question_fingerprint(question->>'prompt'));
create index generated_prompt_quiz on learning_private.questions(learning_private.question_fingerprint(data->>'prompt'));
create index generated_prompt_weekly on learning_private.weekly_language_questions(learning_private.question_fingerprint(data->>'prompt'));
create index generated_prompt_article on public.articles(learning_private.question_fingerprint(data#>>'{practice,prompt}'));
create index generated_prompt_editorial on learning_private.editorial_entries(
  learning_private.question_fingerprint(case when type='question' then data->>'prompt' else data#>>'{practice,prompt}' end));

create function learning_private.known_question(prompt text)
returns boolean language sql stable set search_path=''
as $$
  with normalized as (select learning_private.question_fingerprint(prompt) as key)
  select exists(select 1 from learning_private.practice_bank b,normalized n where learning_private.question_fingerprint(b.question->>'prompt')=n.key)
    or exists(select 1 from learning_private.questions q,normalized n where learning_private.question_fingerprint(q.data->>'prompt')=n.key)
    or exists(select 1 from learning_private.weekly_language_questions q,normalized n where learning_private.question_fingerprint(q.data->>'prompt')=n.key)
    or exists(select 1 from public.articles a,normalized n where learning_private.question_fingerprint(a.data#>>'{practice,prompt}')=n.key)
    or exists(select 1 from learning_private.editorial_entries e,normalized n
      where learning_private.question_fingerprint(case when e.type='question' then e.data->>'prompt' else e.data#>>'{practice,prompt}' end)=n.key);
$$;

revoke all on function learning_private.question_fingerprint(text),learning_private.known_question(text) from public,anon,authenticated;

create function public.study_alphabet_words(initial text)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
begin
  perform learning_private.require_learner(auth.uid());
  if initial is null or initial !~ '^[a-z]$' then raise exception 'Choose a letter from A to Z'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('en',v.en,'hi',v.hi) order by v.en),'[]'::jsonb)
    from public.vocabulary v where v.published and v.curated and left(lower(v.en),1)=initial);
end;
$$;
revoke all on function public.study_alphabet_words(text) from public,anon,authenticated;
grant execute on function public.study_alphabet_words(text) to authenticated;

create function public.generation_question_examples(step_key integer)
returns jsonb language sql stable security definer set search_path=''
as $$
  select coalesce(jsonb_agg(prompt),'[]'::jsonb)
  from (
    select question->>'prompt' as prompt from learning_private.practice_bank
    where step_number=step_key order by (source='gemini') desc,id desc limit 32
  ) sampled;
$$;
revoke all on function public.generation_question_examples(integer) from public,anon,authenticated;
grant execute on function public.generation_question_examples(integer) to service_role;


create or replace function public.prepare_shared_edition(edition_day date)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  edition learning_private.shared_editions;
  selection jsonb;
  available integer; existing_topics jsonb; topic_slots integer;
begin
  if edition_day not between learning_private.common_today() and learning_private.common_today()+1 then
    raise exception 'Choose today or tomorrow';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(584915);
  insert into learning_private.shared_editions(day) values(edition_day) on conflict do nothing;
  select * into edition from learning_private.shared_editions where day=edition_day;

  if edition.quiz is null then
    with seen as (
      select distinct lower(btrim(q->>'prompt')) as prompt
      from learning_private.shared_editions d cross join lateral jsonb_array_elements(d.quiz) q
      where d.day between edition_day-21 and edition_day-1
    ), options as (
      select distinct on (lower(btrim(q.data->>'prompt'))) q.id,q.data,seen.prompt is not null as reused
      from learning_private.questions q left join seen on seen.prompt=lower(btrim(q.data->>'prompt'))
      where q.published and
        (q.kind in ('gk','skill') or coalesce(q.data->>'level','Beginner') in ('Beginner','Foundation'))
        and (not (q.data ? 'eventDate') or (q.data->>'eventDate' ~ '^\d{4}-\d{2}-\d{2}$'
          and q.data->>'eventDate' between (edition_day-7)::text and edition_day::text
          and q.data->>'source' like 'https://%' and q.data ? 'verifiedAt'))
      order by lower(btrim(q.data->>'prompt')),q.id
    ), ranked as (
      select *,row_number() over(partition by data->>'kind' order by reused,md5(edition_day::text||id)) as variety
      from options
    ), picked as (
      select data,reused,variety,id from ranked order by reused,variety,md5(edition_day::text||id) limit 10
    )
    select jsonb_agg(data order by reused,variety,md5(edition_day::text||id)) into selection from picked;
    if jsonb_array_length(selection)=10 then
      update learning_private.shared_editions set quiz=selection where day=edition_day;
    end if;
  end if;

  existing_topics:=coalesce(edition.knowledge,'[]'::jsonb);
  topic_slots:=greatest(0,6-jsonb_array_length(existing_topics));
  if topic_slots>0 or not exists(select 1 from jsonb_array_elements(existing_topics) k where k->>'category'='Current affairs') then
    with seen as (
      select q->>'id' as id
      from learning_private.shared_editions d cross join lateral jsonb_array_elements(d.knowledge) q
      where d.day<=edition_day
    ), choices as (
      select a.id,a.data,row_number() over(partition by a.data->>'category' order by md5(edition_day::text||a.id)) seq
      from public.articles a
      where a.published and not exists(select 1 from seen where seen.id=a.id)
        and (not (a.data ? 'eventDate') or (a.data->>'eventDate' between (edition_day-7)::text and edition_day::text
          and a.data->>'source' like 'https://%' and a.data ? 'verifiedAt'))
    ), verified_news as (
      select 'news-'||q.id as id,1 as seq,jsonb_build_object(
        'id','news-'||q.id,'kind','GK','category','Current affairs','title',q.data->>'topic',
        'summary',q.data->>'prompt','paragraphs',jsonb_build_array(q.data->>'explanation'),
        'action','Open the source and check the event date.',
        'source',q.data->>'source','sourceTitle',q.data->>'sourceTitle',
        'dateBasis',q.data->>'dateBasis','sourcePublishedAt',q.data->>'sourcePublishedAt','eventDate',q.data->>'eventDate','verifiedAt',q.data->>'verifiedAt',
        'practice',jsonb_build_object('prompt',q.data->>'prompt','options',q.data->'options',
          'answer',q.data->'answer','explanation',q.data->>'explanation')) as data
      from learning_private.questions q where q.published and q.data->>'category'='Current affairs'
        and not exists(select 1 from jsonb_array_elements(existing_topics) k where k->>'category'='Current affairs')
        and q.data->>'eventDate' between (edition_day-7)::text and edition_day::text
        and q.data->>'source' like 'https://%' and q.data ? 'verifiedAt'
        and not exists(select 1 from seen where seen.id='news-'||q.id)
      order by q.data->>'eventDate' desc,q.id limit 1
    ), combined as (
      select id,seq,data from choices union all select id,seq,data from verified_news
    )
    select jsonb_agg(data order by data->>'category',id) into selection
      from (select id,data from combined
        where topic_slots>0 or data->>'category'='Current affairs'
        order by (data->>'category'='Current affairs') desc,seq,md5(edition_day::text||id) limit greatest(1,topic_slots)) picked;
    if selection is not null then
      update learning_private.shared_editions set knowledge=existing_topics || selection where day=edition_day;
    end if;
  end if;

  select count(*) into available from learning_private.shared_words where day=edition_day;
  if available=0 then
    with appearances as (
      select word_id,max(day) last_seen,count(*) uses from learning_private.shared_words group by word_id
    ), sourced as (
      select v.*,case when v.curated then 'curated'
        when v.id ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then 'ai' else 'starter' end as word_source
      from public.vocabulary v where v.published
    ), ranked as (
      select v.*,coalesce(a.last_seen>=edition_day-14,false) as recent,
        row_number() over (partition by v.word_source order by a.last_seen nulls first,
          a.uses nulls first,md5(edition_day::text||':'||v.id)) as source_rank
      from sourced v left join appearances a on a.word_id=v.id
    ), picked as (
      select * from ranked order by recent,(word_source='starter'),source_rank,md5(edition_day::text||':'||id) limit 10
    )
    insert into learning_private.shared_words(day,position,word_id,snapshot)
    select edition_day,row_number() over(order by md5(edition_day::text||':order:'||id)),id,
      jsonb_build_object('id',id,'en',en,'hi',hi,
        'example',case when curated and example='Practise the word in a sentence.' then '' else example end,
        'example_hi',example_hi,'level',level)
    from picked where (select count(*) from picked)=10;
  end if;
  return (select jsonb_build_object('quiz',coalesce(jsonb_array_length(quiz),0),
    'knowledge',coalesce(jsonb_array_length(knowledge),0),
    'words',(select count(*) from learning_private.shared_words where day=edition_day))
    from learning_private.shared_editions where day=edition_day);
end;
$$;

create or replace function public.unassigned_daily_inventory()
returns jsonb language sql stable security definer set search_path=''
as $$
  select jsonb_build_object(
    'knowledge',(select count(*) from public.articles a where a.published and not exists(
      select 1 from learning_private.shared_editions e cross join lateral jsonb_array_elements(e.knowledge) k where k->>'id'=a.id)),
    'words',(select count(*) from public.vocabulary v where v.published and not v.curated and v.id ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' and not exists(
      select 1 from learning_private.shared_words w where w.word_id=v.id)),
    'article_titles',coalesce((select jsonb_agg(title) from (
      select a.data->>'title' title from public.articles a order by position desc,id limit 150) topics),'[]'),
    'recent_prompts',coalesce((select jsonb_agg(prompt) from (
      select data->>'prompt' as prompt from learning_private.editorial_entries
      where type='question' order by changed_at desc limit 35) recent),'[]'),
    'recent_words',coalesce((select jsonb_agg(en) from (
      select en from public.vocabulary order by created_at desc limit 300) words),'[]'));
$$;

create or replace function public.finish_practice_generation(day_key date, step_key integer, drafts jsonb, failure text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item jsonb; accepted integer := 0; correct_index integer; options jsonb; prompt text;
  existing learning_private.practice_generation_runs; stable_id text;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  select * into existing from learning_private.practice_generation_runs where run_day=day_key and step_number=step_key for update;
  if existing.run_day is null or existing.status<>'working' then raise exception 'No reserved generation run'; end if;
  if drafts is null then drafts := '[]'::jsonb; end if;
  if jsonb_typeof(drafts)<>'array' or jsonb_array_length(drafts)>5 then raise exception 'Invalid generation batch'; end if;
  perform pg_catalog.pg_advisory_xact_lock(584912);
  for item in select value from jsonb_array_elements(drafts) value loop
    options := item->'options'; prompt := trim(item->>'prompt');
    if coalesce(item->>'policy_version','')<>'2'
      or coalesce(item->>'curriculum_day','') !~ '^[0-9]{1,2}$'
      or length(coalesce(item->>'skill',''))<3 then continue; end if;
    if (item->>'curriculum_day')::integer not between 1 and learning_private.practice_day_limit(step_key)
      then continue; end if;
    if item->>'language' not in ('en','hi') or item->>'type'<>'mcq' or prompt is null or length(prompt)<20
      or length(prompt)>500 or jsonb_typeof(options)<>'array' or jsonb_array_length(options)<>4
      or jsonb_typeof(item->'answer')<>'number' or length(coalesce(item->>'explanation',''))<25
      or length(coalesce(item->>'revision',''))<10 then continue; end if;
    correct_index := (item->>'answer')::integer;
    if correct_index not between 0 and 3 or
      (select count(distinct lower(trim(value))) from jsonb_array_elements_text(options) value)<>4 then continue; end if;
    if learning_private.known_question(prompt) then continue; end if;
    stable_id := 'gemini-' || day_key || '-' || step_key || '-' || md5(lower(prompt));
    insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
      values(stable_id,step_key,item->>'language',
        jsonb_build_object('type','mcq','language',item->>'language','prompt',prompt,'options',options,
          'explanation',item->>'explanation','revision',item->>'revision','policy_version',2,
          'curriculum_day',(item->>'curriculum_day')::integer,'skill',item->>'skill','reviewed',step_key>10),
        jsonb_build_object('type','mcq','value',options->correct_index),'gemini')
      on conflict do nothing;
    if found then accepted := accepted+1; end if;
  end loop;
  update learning_private.practice_generation_runs set generated=least(5,generated+accepted),
    status=case when generated+accepted>=5 then 'done' when attempts>=24 then 'failed' else 'partial' end,
    next_retry_at=now()+make_interval(mins=>least(60,power(2,least(attempts,6))::int)),
    last_error=left(coalesce(failure,case when accepted=0 then 'No valid unique questions accepted' end),300) where run_day=day_key and step_number=step_key;
  return (select jsonb_build_object('generated',generated,'status',status,'attempts',attempts)
    from learning_private.practice_generation_runs where run_day=day_key and step_number=step_key);
end;
$$;

create or replace function public.finish_editorial_run(run_id uuid, candidates jsonb, succeeded boolean)
returns integer language plpgsql security definer set search_path = ''
as $$
declare run learning_private.generation_runs; entry jsonb; body jsonb; entry_type text; entry_stage text; entry_id text;
  written integer:=0; allow_automatic boolean;
begin
  select * into run from learning_private.generation_runs where id=run_id for update;
  if not found then raise exception 'Unknown generation run'; end if;
  if run.status<>'running' then return run.count; end if;
  if succeeded and (jsonb_typeof(candidates) is distinct from 'array' or jsonb_array_length(candidates)>24 or pg_column_size(candidates)>400000)
    then raise exception 'Invalid generation batch'; end if;
  select auto_language into allow_automatic from learning_private.generation_settings;
  if succeeded then
    perform pg_catalog.pg_advisory_xact_lock(584912);
    for entry in select jsonb_array_elements(candidates) loop
      entry_type:=entry->>'type'; body:=entry->'data'; entry_id:=gen_random_uuid()::text;
      begin
        perform learning_private.validate_content(entry_type,body);
        if learning_private.known_question(case when entry_type='question' then body->>'prompt'
          when entry_type='article' then body#>>'{practice,prompt}' end) then continue; end if;
        if entry_type='article' and (
          exists(select 1 from public.articles a where learning_private.question_fingerprint(a.data->>'title')=learning_private.question_fingerprint(body->>'title'))
          or exists(select 1 from learning_private.editorial_entries e where e.type='article'
            and learning_private.question_fingerprint(e.data->>'title')=learning_private.question_fingerprint(body->>'title'))
        ) then continue; end if;
      exception when raise_exception or invalid_datetime_format or datetime_field_overflow or invalid_text_representation then continue;
      end;
      body:=(body-'verified'-'verifiedAt')||jsonb_build_object('id',entry_id);
      entry_stage:=case when run.scope in ('scheduled','refill') and allow_automatic and entry_type='question'
        and (body->>'category' is distinct from 'Current affairs' or
          (coalesce(body->>'source','') like 'https://%' and body->>'eventDate' is not null))
        then 'published' else 'draft' end;
      if entry_stage='published' and body->>'category'='Current affairs' then
        body:=body||jsonb_build_object('sourceCheckedAt',learning_private.common_today(),'verifiedAt',learning_private.common_today());
      end if;
      insert into learning_private.editorial_entries(id,type,stage,data,origin) values(entry_id,entry_type,entry_stage,body,'gemini');
      insert into learning_private.editorial_versions(id,revision,stage,data) values(entry_id,1,entry_stage,body);
      if entry_stage='published' then perform learning_private.apply_publication(entry_id,entry_type,body,true); end if;
      written:=written+1;
    end loop;
  end if;
  update learning_private.generation_runs set status=case when succeeded and written>0 then 'completed' else 'failed' end,
    finished_at=now(),count=written where id=run_id;
  return written;
end;
$$;

create or replace function public.publish_knowledge_topics(candidates jsonb)
returns integer language plpgsql security definer set search_path=''
as $$
declare item jsonb; id_key text; written int:=0;
begin
  if jsonb_typeof(candidates) is distinct from 'array' or jsonb_array_length(candidates)>8 or pg_column_size(candidates)>55000
    then raise exception 'Invalid knowledge batch'; end if;
  perform pg_catalog.pg_advisory_xact_lock(584912);
  for item in select value from jsonb_array_elements(candidates) loop
    begin
      perform learning_private.validate_content('article',item);
      if item->>'category'='Current affairs' and (item->>'verifiedAt' is null or item->>'eventDate' is null) then continue; end if;
      if item ? 'practice' and (coalesce(item#>>'{practice,answer}','') !~ '^[0-3]$'
        or coalesce(jsonb_array_length(item#>'{practice,options}'),0)<>4
        or coalesce(char_length(item#>>'{practice,prompt}'),0)<8 or coalesce(char_length(item#>>'{practice,explanation}'),0)<8)
      then continue; end if;
      if learning_private.known_question(item#>>'{practice,prompt}')
        or exists(select 1 from public.articles a where learning_private.question_fingerprint(a.data->>'title')=learning_private.question_fingerprint(item->>'title'))
        or exists(select 1 from learning_private.editorial_entries e where e.type='article'
          and learning_private.question_fingerprint(e.data->>'title')=learning_private.question_fingerprint(item->>'title')) then continue; end if;
      id_key:=gen_random_uuid()::text;
      item:=item || jsonb_build_object('id',id_key);
      insert into learning_private.editorial_entries(id,type,stage,data,origin) values(id_key,'article','published',item,'gemini');
      insert into learning_private.editorial_versions(id,revision,stage,data) values(id_key,1,'published',item);
      perform learning_private.apply_publication(id_key,'article',item,true);
      written:=written+1;
    exception when raise_exception or invalid_datetime_format or invalid_text_representation then
      continue;
    end;
  end loop;
  return written;
end;
$$;

commit;
