-- Intermediate 201-300 targeted quality patch. Data only; preserves original bank and learner history.
-- Replacement rows are intentionally not marked independently reviewed.
DO $patch$
DECLARE changed integer;
BEGIN
  CREATE TEMP TABLE intermediate_quality_stage ON COMMIT DROP AS
with base as materialized (
 select a.level_number level,a.position pos,b.language,b.id,b.question q,b.solution s
 from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id and b.language=a.language
 where a.level_number between 201 and 300 and b.owner_release_selected and not b.reviewed
), marks as (
 select *, q->>'prompt' p,s->>'value' answer, substring(q->>'prompt' from 'यहाँ “([^”]+)”') word,
 q->>'format'='vocabulary' and language='hi' vocab,
 length(q->>'prompt')>400 long_prompt,
 (q->>'options' like '%त्रुटि या तथ्य का परीक्षण करना%') generic,
 exists(select 1 from regexp_split_to_table(s->>'value',' / ') v where length(v)>=3 and strpos(q->>'prompt',v)>0) leak,
 (q->>'prompt' like '%“सहेजना”%' and q->'options' @> '["किसी चीज को सुरक्षित रखना","बाद के संदर्भ के लिए रखना"]'::jsonb) ambiguous
 from base
), edits as (
 select *, ('{"नाचना":"ताल या लय पर अंगों को हिलाना","गुनगुनाना":"धीमी आवाज में धुन गाना","उठना":"नीची या बैठी अवस्था से ऊपर आना","जागना":"नींद से बाहर आना","झुकना":"शरीर या वस्तु को नीचे की ओर मोड़ना","तैरना":"पानी में शरीर से आगे बढ़ना","बोलना":"आवाज से शब्द व्यक्त करना","हँसना":"प्रसन्नता में हँसी प्रकट करना","कूदना":"पैरों के बल जमीन से उछलना","खेलना":"मनोरंजन या प्रतियोगिता की गतिविधि में भाग लेना","चलना":"पैरों से आगे बढ़ना","रुकना":"आगे बढ़ना बंद करना","रोना":"दुख आदि में आँसू बहाना","ठहरना":"कुछ समय के लिए किसी स्थान पर रुकना","दौड़ना":"तेज गति से पैरों के बल आगे बढ़ना","बैठना":"शरीर का भार आसन पर टिकाना","मुसकराना":"चेहरे पर हल्की हँसी लाना","सोना":"नींद की अवस्था में होना"}'::jsonb)->>word meaning,
 case when level between 261 and 290 then (array['दीवार पर बनी चित्राकृति','समय मापने का उपकरण','हाथ से बजाया जाने वाला वाद्य','कपड़े बनाने का तंतु','किसी स्थान का पता','लिखित सूचना का पत्र','पानी रखने का बर्तन','यात्रा का साधन'])[1+(pos%8)]
 else (array['मिट्टी को पानी से गीला करना','कपड़े को मोड़कर रखना','किसी वस्तु का वजन मापना','धागे को गाँठ में बाँधना','फल के छिलके को हटाना','दीवार पर रंग लगाना','पानी को बर्तन में भरना','कागज को छोटे टुकड़ों में काटना'])[1+(pos%8)] end distraction
 from marks
), vocabfix as (
 select *,
 case when vocab and answer='क्रिया के भाव का बोध' then
   jsonb_build_object('prompt', 'उदाहरण: '||split_part(p,'व्याकरण का उदाहरण: ',2)||' इस उदाहरण में “'||word||'” का सही अर्थ चुनिए।',
   'options',replace((q->'options')::text,'क्रिया के भाव का बोध',meaning)::jsonb,
   'explanation','“'||word||'” का अर्थ '||meaning||' है।','note','“'||word||'” का अर्थ '||meaning||' है।',
   'method','वाक्य पढ़ें और क्रिया का प्रचलित अर्थ पहचानें।')
 when vocab and (generic or leak or ambiguous) then
   jsonb_build_object('prompt',case when leak and p like '%क्रम से%' then 'क्रम से '||split_part(p,'क्रम से ',2)
   when leak and word is not null then '“'||word||'” का उपयुक्त अर्थ चुनिए।' else p end,
   'options', (select jsonb_agg(case when ambiguous and v='किसी चीज को सुरक्षित रखना' and v<>answer then 'किसी वस्तु को नष्ट करना'
   when ambiguous and v='बाद के संदर्भ के लिए रखना' and v<>answer then 'किसी वस्तु को नष्ट करना'
   when answer like '%त्रुटि या तथ्य का परीक्षण करना%' then replace(replace(v,'किसी वस्तु का परीक्षण करना',distraction),'त्रुटि या तथ्य का परीक्षण करना','सही-गलत की परख करना')
   else replace(v,'त्रुटि या तथ्य का परीक्षण करना',distraction) end order by ord) from jsonb_array_elements_text(q->'options') with ordinality t(v,ord)),
   'method','पहले प्रत्येक शब्द का अर्थ सोचें, फिर विकल्पों की तुलना करें।',
   'trick','मिलते-जुलते शब्दों के अर्थ और प्रसंग का अंतर देखें।')
 else '{}'::jsonb end delta,
 case when vocab and answer='क्रिया के भाव का बोध' then jsonb_set(s,'{value}',to_jsonb(meaning)) when vocab and answer like '%त्रुटि या तथ्य का परीक्षण करना%' then replace(s::text,'त्रुटि या तथ्य का परीक्षण करना','सही-गलत की परख करना')::jsonb else s end ns
 from edits
), polish as (
 select *, case when vocab and answer like '%त्रुटि या तथ्य का परीक्षण करना%' then replace((q||delta)::text,'त्रुटि या तथ्य का परीक्षण करना','सही-गलत की परख करना')::jsonb else q||delta end nq0 from vocabfix
), final as (
 select level,pos,language,id,q,s,
 case when language='hi' then replace((
  case when long_prompt then jsonb_set(nq0,'{prompt}',to_jsonb(
    replace(replace(replace(replace(nq0->>'prompt','दोनों उदाहरणों के संकेत अलग-अलग पढ़कर पहले और दूसरे का उत्तर उसी क्रम में चुनें। ','क्रम से उत्तर दें। '),' पहला उदाहरण: ',E'\n1. '),' दूसरा उदाहरण: ',E'\n2. '),' क्रम से सही पद हैं ____.','')
  )) else nq0 end
 )::text,'मुसकराेगा','मुसकराएगा')::jsonb 
 else case when long_prompt then jsonb_set(nq0,'{prompt}',to_jsonb(replace(nq0->>'prompt',' / ',E'\n/ '))) else nq0 end end nq,
 case when language='hi' then replace(ns::text,'मुसकराेगा','मुसकराएगा')::jsonb else ns end ns
 from polish
)
 , compact as (
select level,pos,language,id,q,s,ns,
case when language='hi' and nq->>'prompt' like '%दिए रूपों में से सही रूप लिखें: %' and ns->>'value' like '% / %' and length(nq->>'prompt')>400
and cardinality(regexp_split_to_array(split_part(nq->>'prompt','दिए रूपों में से सही रूप लिखें: ',2),' / '))=8
then jsonb_set(nq,'{prompt}',to_jsonb(
replace(split_part(nq->>'prompt','दिए रूपों में से सही रूप लिखें: ',1),' क्रम से सही पद हैं ____।','') ||
E'\nपहले के विकल्प: '||(select string_agg(distinct a,' | ' order by a) from unnest(regexp_split_to_array(split_part(nq->>'prompt','दिए रूपों में से सही रूप लिखें: ',2),' / ')) with ordinality x(a,i) where i%2=1)||
E'\nदूसरे के विकल्प: '||(select string_agg(distinct rtrim(a,'।'),' | ' order by rtrim(a,'।')) from unnest(regexp_split_to_array(split_part(nq->>'prompt','दिए रूपों में से सही रूप लिखें: ',2),' / ')) with ordinality x(a,i) where i%2=0)||
E'\nसही जोड़ी / से अलग करके लिखें।'))
else nq end nq
from final
)
select level,pos,language,id,id||'-intermediate-quality-v1' new_id,md5(q::text) hash,nq question,ns solution from compact where nq is distinct from q or ns is distinct from s
union all
select b.level,b.pos,b.language,b.id,b.id||'-intermediate-quality-v1',md5(b.q::text),b.q||p.delta,p.solution
from base b join jsonb_to_recordset('[{"id":"phase2-hi-e4552421357cfd123f0f3463","delta":{"prompt":"गद्यांश पढ़कर उत्तर दें: 1. “हाथ बँटाना” का अर्थ क्या है? 2. रीना की दृढ़ तैयारी के लिए कौन-सा मुहावरा उचित है? क्रम से सही जोड़ी चुनिए।","options":["काम में सहायता करना / नाक में दम करना","बहुत परेशान करना / नाक में दम करना","बहुत परेशान करना / कमर कसना","काम में सहायता करना / कमर कसना"],"passage":"बच्चों ने सफाई में माता का हाथ बँटाया। परीक्षा की तैयारी के लिए रीना ने पूरी तरह तैयारी शुरू की।","note":"पहले का सही उत्तर: काम में सहायता करना। दूसरे का सही उत्तर: कमर कसना।","explanation":"पहले का सही उत्तर: काम में सहायता करना। दूसरे का सही उत्तर: कमर कसना।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"काम में सहायता करना / कमर कसना"}},{"id":"phase2-hi-a525d0019d8d3a2035bb9cf9","delta":{"prompt":"1. “मुँह की खाना” का सही प्रयोग किस वाक्य में है? 2. लगातार कड़ी मेहनत करने के भाव के लिए कौन-सा मुहावरा उचित है? क्रम से सही जोड़ी चुनिए।","options":["गलत तर्क करने वाले को बहस में मुँह की खानी पड़ी। / नाक में दम करना","लगातार शोर ने पड़ोसियों की नाक में दम कर दिया। / दिन-रात एक करना","गलत तर्क करने वाले को बहस में मुँह की खानी पड़ी। / दिन-रात एक करना","लगातार शोर ने पड़ोसियों की नाक में दम कर दिया। / नाक में दम करना"],"note":"पहले का सही उत्तर: गलत तर्क करने वाले को बहस में मुँह की खानी पड़ी।। दूसरे का सही उत्तर: दिन-रात एक करना।","explanation":"पहले का सही उत्तर: गलत तर्क करने वाले को बहस में मुँह की खानी पड़ी।। दूसरे का सही उत्तर: दिन-रात एक करना।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"गलत तर्क करने वाले को बहस में मुँह की खानी पड़ी। / दिन-रात एक करना"}},{"id":"phase3-hi-5b914c296cb1dedd015fb204","delta":{"prompt":"गद्यांश पढ़कर उत्तर दें: 1. हारने के भाव को “मुँह की खाना” वाले किस वाक्य से व्यक्त किया गया है? 2. साथी के अचानक चुप हो जाने का उचित मुहावरा चुनें। क्रम से सही जोड़ी चुनिए।","options":["लगातार शोर ने पड़ोसियों की नाक में दम कर दिया। / नाक में दम करना","गलत तर्क करने वाले को बहस में मुँह की खानी पड़ी। / नाक में दम करना","गलत तर्क करने वाले को बहस में मुँह की खानी पड़ी। / साँप सूँघ जाना","लगातार शोर ने पड़ोसियों की नाक में दम कर दिया। / साँप सूँघ जाना"],"passage":"बहस में गलत तर्क देने वाला हार गया। परिणाम सुनते ही उसका साथी अचानक चुप हो गया।","note":"पहले का सही उत्तर: गलत तर्क करने वाले को बहस में मुँह की खानी पड़ी।। दूसरे का सही उत्तर: साँप सूँघ जाना।","explanation":"पहले का सही उत्तर: गलत तर्क करने वाले को बहस में मुँह की खानी पड़ी।। दूसरे का सही उत्तर: साँप सूँघ जाना।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"गलत तर्क करने वाले को बहस में मुँह की खानी पड़ी। / साँप सूँघ जाना"}},{"id":"phase3-hi-40969b065116345800587491","delta":{"prompt":"1. छोटी बहन अपने दादा की आँखों का तारा है। यहाँ “आँखों का तारा” का अर्थ क्या है? 2. किसी को धोखा देने के भाव का उचित मुहावरा चुनें। क्रम से सही जोड़ी चुनिए।","options":["बहुत प्रिय व्यक्ति / नाक में दम करना","बहुत प्रिय व्यक्ति / आँखों में धूल झोंकना","बहुत परेशान करना / नाक में दम करना","बहुत परेशान करना / आँखों में धूल झोंकना"],"note":"पहले का सही उत्तर: बहुत प्रिय व्यक्ति। दूसरे का सही उत्तर: आँखों में धूल झोंकना।","explanation":"पहले का सही उत्तर: बहुत प्रिय व्यक्ति। दूसरे का सही उत्तर: आँखों में धूल झोंकना।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"बहुत प्रिय व्यक्ति / आँखों में धूल झोंकना"}},{"id":"phase3-hi-445410bb71457f1681cec626","delta":{"prompt":"1. “हाथ मलना” का सही प्रयोग किस वाक्य में है? 2. किसी के विरुद्ध भड़काने के भाव के लिए कौन-सा मुहावरा उचित है? क्रम से सही जोड़ी चुनिए।","options":["समय गँवाकर वह हाथ मलता रह गया। / कान भरना","लगातार शोर ने पड़ोसियों की नाक में दम कर दिया। / कान भरना","लगातार शोर ने पड़ोसियों की नाक में दम कर दिया। / नाक में दम करना","समय गँवाकर वह हाथ मलता रह गया। / नाक में दम करना"],"note":"पहले का सही उत्तर: समय गँवाकर वह हाथ मलता रह गया।। दूसरे का सही उत्तर: कान भरना।","explanation":"पहले का सही उत्तर: समय गँवाकर वह हाथ मलता रह गया।। दूसरे का सही उत्तर: कान भरना।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"समय गँवाकर वह हाथ मलता रह गया। / कान भरना"}},{"id":"phase3-hi-9efedcb0b15dd9abb148b4cf","delta":{"prompt":"1. काव्य में “वन” का उचित पर्याय चुनिए। 2. “गिरि” और “पर्वत” का साझा अर्थ चुनिए। क्रम से सही जोड़ी चुनिए।","options":["अरण्य / विशाल खारा जल क्षेत्र","जलधि / विशाल खारा जल क्षेत्र","अरण्य / ऊँचा प्राकृतिक भूभाग","जलधि / ऊँचा प्राकृतिक भूभाग"],"note":"पहले का सही उत्तर: अरण्य। दूसरे का सही उत्तर: ऊँचा प्राकृतिक भूभाग।","explanation":"पहले का सही उत्तर: अरण्य। दूसरे का सही उत्तर: ऊँचा प्राकृतिक भूभाग।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"अरण्य / ऊँचा प्राकृतिक भूभाग"}},{"id":"phase3-hi-9be75aacf7b5a7b9836a4e18","delta":{"prompt":"1. “वृक्ष” का एक पर्याय चुनिए। 2. “सरिता” और “तटिनी” का साझा भाव क्या है? क्रम से सही जोड़ी चुनिए।","options":["पेड़ / विशाल खारा जल क्षेत्र","पेड़ / बहती जलधारा","समुद्र / बहती जलधारा","समुद्र / विशाल खारा जल क्षेत्र"],"note":"पहले का सही उत्तर: पेड़। दूसरे का सही उत्तर: बहती जलधारा।","explanation":"पहले का सही उत्तर: पेड़। दूसरे का सही उत्तर: बहती जलधारा।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"पेड़ / बहती जलधारा"}},{"id":"phase3-hi-e9b0b43370db67406c09e380","delta":{"prompt":"1. “समाप्ति” और “अवसान” का साझा अर्थ क्या है? 2. “सखा” और “मित्र” का साझा भाव चुनिए। क्रम से सही जोड़ी चुनिए।","options":["सागर / स्नेही साथी","अंत / विशाल खारा जल क्षेत्र","सागर / विशाल खारा जल क्षेत्र","अंत / स्नेही साथी"],"note":"पहले का सही उत्तर: अंत। दूसरे का सही उत्तर: स्नेही साथी।","explanation":"पहले का सही उत्तर: अंत। दूसरे का सही उत्तर: स्नेही साथी।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"अंत / स्नेही साथी"}},{"id":"phase3-hi-c96ceb4966b87521f8570462","delta":{"prompt":"1. “चंद्रमा” का काव्यात्मक पर्याय चुनिए। 2. “रात्रि” और “निशा” का सामान्य पर्याय चुनिए। क्रम से सही जोड़ी चुनिए।","options":["समुद्र / सागर","समुद्र / रात","शशि / रात","शशि / सागर"],"note":"पहले का सही उत्तर: शशि। दूसरे का सही उत्तर: रात।","explanation":"पहले का सही उत्तर: शशि। दूसरे का सही उत्तर: रात।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"शशि / रात"}},{"id":"phase2-hi-0c1a3a6a75a5a624e2e3d7ee","delta":{"prompt":"1. “गगन” और “नभ” का साझा भाव चुनिए। 2. “पंकज” और “सरोज” का सामान्य पर्याय चुनिए। क्रम से सही जोड़ी चुनिए।","options":["विशाल खारा जल क्षेत्र / सागर","ऊपर फैला अंतरिक्ष / सागर","विशाल खारा जल क्षेत्र / कमल","ऊपर फैला अंतरिक्ष / कमल"],"note":"पहले का सही उत्तर: ऊपर फैला अंतरिक्ष। दूसरे का सही उत्तर: कमल।","explanation":"पहले का सही उत्तर: ऊपर फैला अंतरिक्ष। दूसरे का सही उत्तर: कमल।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"ऊपर फैला अंतरिक्ष / कमल"}},{"id":"phase2-hi-b82e6776f342872f98336ba4","delta":{"prompt":"गद्यांश पढ़कर उत्तर दें: 1. “दिवस” और “दिवा” का सामान्य पर्याय क्या है? 2. “सरिता” और “तटिनी” किसके पर्याय हैं? क्रम से सही जोड़ी चुनिए।","options":["दिन / विशाल खारा जल क्षेत्र","सागर / बहती जलधारा","सागर / विशाल खारा जल क्षेत्र","दिन / बहती जलधारा"],"passage":"सूर्योदय के बाद गाँव में काम शुरू हुआ। पास ही पानी की एक धारा खेतों की ओर बह रही थी।","note":"पहले का सही उत्तर: दिन। दूसरे का सही उत्तर: बहती जलधारा।","explanation":"पहले का सही उत्तर: दिन। दूसरे का सही उत्तर: बहती जलधारा।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"दिन / बहती जलधारा"}},{"id":"phase2-hi-19d3c018d8f8f3b358a54ea2","delta":{"prompt":"1. संस्था की उपलब्धि से सभी को गर्व हुआ। इस अनुभूति के लिए सटीक शब्द चुनें। 2. सभा में अतिथि के प्रति आदर का भाव व्यक्त करने वाला शब्द चुनें। क्रम से सही जोड़ी चुनिए।","options":["आशंका / सम्मान","गौरव / सम्मान","गौरव / आशंका","आशंका / आशंका"],"note":"पहले का सही उत्तर: गौरव। दूसरे का सही उत्तर: सम्मान।","explanation":"पहले का सही उत्तर: गौरव। दूसरे का सही उत्तर: सम्मान।","method":"दोनों संकेत अलग-अलग पढ़ें और सही उत्तर क्रम से मिलाएँ।","trick":"शब्दों के लाक्षणिक या संदर्भगत अर्थ पर ध्यान दें।","common_mistake":"पहले और दूसरे उत्तर का क्रम न बदलें।"},"solution":{"type":"mcq","value":"गौरव / सम्मान"}}]'::jsonb) p(id text,delta jsonb,solution jsonb) on b.id=p.id;
  IF (SELECT count(*) FROM intermediate_quality_stage) <> 759 OR
     (SELECT count(DISTINCT (level,language,pos)) FROM intermediate_quality_stage) <> 759 THEN
    RAISE EXCEPTION 'Audited bank changed; stop and re-audit';
  END IF;
  IF EXISTS (SELECT 1 FROM intermediate_quality_stage t
     WHERE t.level NOT BETWEEN 201 AND 300 OR t.question->>'language' IS DISTINCT FROM t.language
     OR learning_private.level_question_valid(t.question,t.solution) IS NOT TRUE
     OR EXISTS (SELECT 1 FROM learning_private.level_question_bank b WHERE b.id=t.new_id)
     OR NOT EXISTS (SELECT 1 FROM learning_private.level_question_bank b WHERE b.id=t.id AND md5(b.question::text)=t.hash AND NOT b.reviewed AND b.owner_release_selected)
  ) THEN RAISE EXCEPTION 'Invalid or stale replacement'; END IF;
  IF EXISTS (SELECT 1 FROM intermediate_quality_stage t WHERE t.question->>'format'='vocabulary' AND EXISTS
    (SELECT 1 FROM regexp_split_to_table(t.solution->>'value',' / ') v WHERE length(v)>=3 AND strpos(t.question->>'prompt',v)>0))
  THEN RAISE EXCEPTION 'Vocabulary answer exposure'; END IF;
  INSERT INTO learning_private.level_question_bank(id,language,question,solution,reviewed,owner_release_selected)
  SELECT new_id,language,question,solution,false,true FROM intermediate_quality_stage;
  UPDATE learning_private.level_questions a SET question_id=t.new_id
  FROM intermediate_quality_stage t WHERE a.level_number=t.level AND a.language=t.language AND a.position=t.pos AND a.question_id=t.id;
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed<>759 THEN RAISE EXCEPTION 'Expected 759 corrected slots; got %', changed; END IF;
  IF EXISTS (SELECT 1 FROM intermediate_quality_stage t WHERE NOT EXISTS
    (SELECT 1 FROM learning_private.playable_level_questions v WHERE v.id=t.new_id AND v.level_number=t.level AND v.language=t.language))
  THEN RAISE EXCEPTION 'Replacement not playable'; END IF;
  IF EXISTS (SELECT 1 FROM generate_series(201,300) l(level) CROSS JOIN (VALUES ('en'),('hi')) lang(language)
     LEFT JOIN learning_private.playable_level_questions q ON q.level_number=l.level AND q.language=lang.language GROUP BY l.level,lang.language HAVING count(q.id)<>60)
  THEN RAISE EXCEPTION 'Expected 60 playable questions per level and language'; END IF;
END
$patch$;
