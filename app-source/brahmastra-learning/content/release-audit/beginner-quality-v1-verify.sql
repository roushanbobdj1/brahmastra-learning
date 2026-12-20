-- Read-only checks for the live Beginner question bank.
select language,count(*) as live_total,count(distinct level_number) as levels,
 count(*) filter(where learning_private.level_question_valid(question,solution) is not true) as malformed
from learning_private.playable_level_questions where level_number between 1 and 100 group by language;
select l.level,lang.language,count(q.id) as live_count
from generate_series(1,100) l(level) cross join (values('en'),('hi')) lang(language)
left join learning_private.playable_level_questions q on q.level_number=l.level and q.language=lang.language
group by l.level,lang.language having count(q.id)<>40;
select language,count(*) as targeted_wording_remaining
from learning_private.playable_level_questions
where level_number between 1 and 100 and (question->>'prompt' like '%After does not use the base verb%' or question->>'prompt' like '%completing the zoo%')
group by language;
select q.language,count(*) as early_direct_object_remaining
from learning_private.playable_level_questions q where q.language='en' and q.level_number between 1 and 5 and q.question->>'prompt' ilike '%direct object%' group by q.language;
select q.language,count(*) filter(where b.reviewed) as reviewed,count(*) filter(where not b.reviewed) as unreviewed
from learning_private.playable_level_questions q join learning_private.level_question_bank b using(id)
where q.level_number between 1 and 100 group by q.language;
