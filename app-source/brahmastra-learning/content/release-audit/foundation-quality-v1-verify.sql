-- Read-only post-release Foundation checks.
select language,count(*) total,count(distinct level_number) levels,
 count(*) filter(where learning_private.level_question_valid(question,solution) is not true) invalid,
 count(*) filter(where id like '%-foundation-quality-v1') fixed
from learning_private.playable_level_questions where level_number between 101 and 200 group by language;
select level_number,language,count(*) n from learning_private.playable_level_questions where level_number between 101 and 200 group by 1,2 having count(*)<>50;
select language,count(*) n from learning_private.playable_level_questions where level_number between 101 and 200 and question->>'format'='vocabulary' and exists(select 1 from regexp_split_to_table(solution->>'value',' / ') v where length(v)>=3 and strpos(question->>'prompt',v)>0) group by language;
select language,count(*) n from learning_private.playable_level_questions where level_number between 101 and 200 and length(question->>'prompt')>400 group by language;
