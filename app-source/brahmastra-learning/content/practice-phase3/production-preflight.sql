-- Read-only check for an authorized database operator, after applying the
-- variable-attempt migration. This does not set any flags or import questions.
begin read only;
select enabled, limited_enabled, generation_enabled
from learning_private.level_path_settings where singleton;

with cells as (
 select c.level_number,k.language,learning_private.level_bank_target(c.level_number) target,
  count(b.id) filter(where b.reviewed and learning_private.level_question_valid(b.question,b.solution)) reviewed_valid,
  count(b.id) filter(where not b.reviewed) unreviewed,
  learning_private.level_language_ready(c.level_number,k.language) ready
 from learning_private.level_catalog c cross join (values('en'),('hi')) k(language)
 left join learning_private.level_questions a on a.level_number=c.level_number and a.language=k.language
 left join learning_private.level_question_bank b on b.id=a.question_id and b.language=k.language
 where c.level_number<=500
 group by c.level_number,k.language
)
select language,count(*) cells,sum(target) required,
 sum(reviewed_valid) reviewed_valid,sum(unreviewed) unreviewed,
 count(*) filter(where ready) ready_cells
from cells group by language order by language;

select level_number,learning_private.level_language_ready(level_number,'en') english_ready,
 learning_private.level_language_ready(level_number,'hi') hindi_ready,ready published
from learning_private.level_catalog
where level_number<=500 and not (
 learning_private.level_language_ready(level_number,'en') and
 learning_private.level_language_ready(level_number,'hi') and ready)
order by level_number;
rollback;
