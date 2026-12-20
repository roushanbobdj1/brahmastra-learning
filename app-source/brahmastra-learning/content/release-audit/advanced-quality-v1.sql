-- Advanced Level 301-400: targeted offline content patch; no AI API calls.
-- Preserves old question rows, review history and learner attempts. New rows remain unreviewed.
DO $patch$
DECLARE changed integer;
BEGIN
CREATE TEMP TABLE advanced_quality_stage ON COMMIT DROP AS
with base as materialized (
select a.level_number level,a.position pos,b.language,b.id,b.question q,b.solution s
from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id and b.language=a.language
where a.level_number between 301 and 400 and b.owner_release_selected and not b.reviewed
), edits as (
select *, q->>'prompt' p,s->>'value' ans,
case id
when 'phase2-hi-01a1f810315fae3ba2a4e6e0' then 'संदर्भ 1: प्रकाशक ने पुस्तक छापी। संदर्भ 2: स्वतंत्रता प्राप्त करना देशवासियों का लक्ष्य था। क्रम से “छापना” और “स्वतंत्रता” के उचित अर्थ चुनें।'
when 'phase2-hi-5fe90ec1052f21d1ee19c3dd' then 'संदर्भ 1: समिति ने समस्या का समाधान खोजा। संदर्भ 2: लेखाकार ने रसीद सहेजी। क्रम से “समाधान” और “सहेजना” के उचित अर्थ चुनें।'
when 'phase3-hi-715bc57e976232cd9268db4c' then 'संदर्भ 1: विद्यार्थियों ने वार्षिक परीक्षा दी। संदर्भ 2: मौसम यात्रा के अनुकूल था। क्रम से “परीक्षा” और “अनुकूल” के उचित अर्थ चुनें।'
when 'phase3-hi-a1835704e94fc10afa34cfa7' then 'संदर्भ 1: पुरस्कार पाना उसकी बड़ी उपलब्धि थी। संदर्भ 2: सचिव ने पत्रावली खोली। क्रम से “उपलब्धि” और “खोलना” के उचित अर्थ चुनें।'
when 'phase3-hi-a1ef372b8b62ca3ba05a7956' then 'संदर्भ 1: वह हिंदी साहित्य पढ़ना पसंद करती है। संदर्भ 2: अन्वेषक ने नया स्थान खोजा। क्रम से “साहित्य” और “खोजना” के उचित अर्थ चुनें।'
else q->>'prompt' end p0
from base
), compact as (
select *, case when language='hi' and length(p0)>400 then
replace(replace(replace(replace(replace(p0,'दोनों उदाहरणों के संकेत अलग-अलग पढ़कर पहले और दूसरे का उत्तर उसी क्रम में चुनें। ','क्रम से उत्तर दें। '),' पहला उदाहरण: ',E'\n1. '),' दूसरा उदाहरण: ',E'\n2. '),' क्रम से सही पद हैं ____.',''),' क्रम से सही पद हैं ____।','')
when language='en' and length(p0)>400 and q->>'format'='matching' then replace(p0,' / ',E'\n/ ')
else p0 end p1
from edits
), prompts as (
select *,case when language='hi' and q->>'format'='fill' and length(p)>400 and p1 like '%दिए रूपों में से सही रूप लिखें: %' and cardinality(regexp_split_to_array(split_part(p1,'दिए रूपों में से सही रूप लिखें: ',2),' / '))=8 then
split_part(p1,'दिए रूपों में से सही रूप लिखें: ',1)||
E'\nपहले के विकल्प: '||(select string_agg(distinct a,' | ' order by a) from unnest(regexp_split_to_array(split_part(p1,'दिए रूपों में से सही रूप लिखें: ',2),' / ')) with ordinality x(a,i) where i%2=1)||
E'\nदूसरे के विकल्प: '||(select string_agg(distinct rtrim(a,'।'),' | ' order by rtrim(a,'।')) from unnest(regexp_split_to_array(split_part(p1,'दिए रूपों में से सही रूप लिखें: ',2),' / ')) with ordinality x(a,i) where i%2=0)||
E'\nसही जोड़ी / से अलग करके लिखें।'
else p1 end p2
from compact
), options as (
select *, case when language='hi' and q->>'format'='vocabulary' and ans not like '%त्रुटि या तथ्य का परीक्षण करना%' and q->>'options' like '%त्रुटि या तथ्य का परीक्षण करना%' and cardinality(regexp_split_to_array(ans,' / '))=2 and split_part(ans,' / ',1)<>split_part(ans,' / ',2) then
(select jsonb_agg(case when v='त्रुटि या तथ्य का परीक्षण करना / '||split_part(ans,' / ',2) then split_part(ans,' / ',2)||' / '||split_part(ans,' / ',2)
when v=split_part(ans,' / ',1)||' / त्रुटि या तथ्य का परीक्षण करना' then split_part(ans,' / ',1)||' / '||split_part(ans,' / ',1) else v end order by ord) from jsonb_array_elements_text(q->'options') with ordinality t(v,ord))
when id='phase2-hi-95df72ae4bdc2dd9fb444046' then replace((q->'options')::text,'त्रुटि या तथ्य का परीक्षण करना','हिसाब की नई प्रति छापना')::jsonb
when id='phase2-hi-7023ca5a3a6fc555edd09129' then replace((q->'options')::text,'त्रुटि या तथ्य का परीक्षण करना','जैसा शब्द लगाकर तुलना की गई है।')::jsonb
when id='phase3-hi-60aac69ea9ebac07d922526f' then replace((q->'options')::text,'त्रुटि या तथ्य का परीक्षण करना','पुस्तक की पांडुलिपि तैयार करना')::jsonb
when id='phase3-hi-96a79e056f514760a326b51c' then replace((q->'options')::text,'त्रुटि या तथ्य का परीक्षण करना','बालक की उजाले से जैसी शब्द द्वारा तुलना है।')::jsonb
when id='phase3-hi-50b048c613f4ac00df0f3bce' then replace((q->'options')::text,'ध्यान से परीक्षण करना','बिना पढ़े आगे भेजना')::jsonb
else q->'options' end opt
from prompts
), final as (
select level,pos,language,id,id||'-advanced-quality-v1' new_id,md5(q::text) hash,md5(s::text) shash, q,s,
case when opt is distinct from q->'options' then jsonb_set(jsonb_set(q,'{prompt}',to_jsonb(p2)),'{options}',opt) else jsonb_set(q,'{prompt}',to_jsonb(p2)) end question,s solution
from options
), stage as (select * from final where question is distinct from q or solution is distinct from s)

select level,pos,language,id,new_id,hash,shash,question,solution from stage;
IF (SELECT count(*) FROM advanced_quality_stage)<>1158 OR (SELECT count(DISTINCT (level,language,pos)) FROM advanced_quality_stage)<>1158 THEN
 RAISE EXCEPTION 'Audited bank changed; stop and re-audit';
END IF;
IF EXISTS (SELECT 1 FROM advanced_quality_stage t WHERE t.level NOT BETWEEN 301 AND 400 OR t.question->>'language' IS DISTINCT FROM t.language OR learning_private.level_question_valid(t.question,t.solution) IS NOT TRUE
 OR EXISTS (SELECT 1 FROM learning_private.level_question_bank b WHERE b.id=t.new_id)
 OR NOT EXISTS (SELECT 1 FROM learning_private.level_question_bank b WHERE b.id=t.id AND b.language=t.language AND md5(b.question::text)=t.hash AND md5(b.solution::text)=t.shash AND NOT b.reviewed AND b.owner_release_selected)
 OR (t.question->>'format'='vocabulary' AND EXISTS (SELECT 1 FROM regexp_split_to_table(t.solution->>'value',' / ') v WHERE length(v)>=3 and strpos(t.question->>'prompt',v)>0)))
THEN RAISE EXCEPTION 'Invalid, stale, or exposed replacement'; END IF;
INSERT INTO learning_private.level_question_bank(id,language,question,solution,reviewed,owner_release_selected)
SELECT new_id,language,question,solution,false,true FROM advanced_quality_stage;
UPDATE learning_private.level_questions a SET question_id=t.new_id FROM advanced_quality_stage t WHERE a.level_number=t.level AND a.language=t.language AND a.position=t.pos AND a.question_id=t.id;
GET DIAGNOSTICS changed=ROW_COUNT;
IF changed<>1158 THEN RAISE EXCEPTION 'Expected 1158 updated slots, got %',changed; END IF;
IF EXISTS (SELECT 1 FROM advanced_quality_stage t WHERE NOT EXISTS (SELECT 1 FROM learning_private.playable_level_questions v WHERE v.id=t.new_id AND v.level_number=t.level AND v.language=t.language))
THEN RAISE EXCEPTION 'Replacement not playable'; END IF;
IF EXISTS (SELECT 1 FROM generate_series(301,400) l(level) CROSS JOIN (VALUES ('en'),('hi')) lang(language) LEFT JOIN learning_private.playable_level_questions q ON q.level_number=l.level AND q.language=lang.language GROUP BY l.level,lang.language HAVING count(q.id)<>70)
THEN RAISE EXCEPTION 'Expected 70 playable questions per level and language'; END IF;
END
$patch$;
