begin;
create function public.study_proficiency()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare learner uuid:=auth.uid();
begin
  perform learning_private.require_learner(learner);
  return (
    with bands as (
      select tracks.track,levels.level,levels.rank from unnest(array['en','hi']) tracks(track)
      cross join unnest(array['Beginner','Foundation','Intermediate','Advanced','Master']) with ordinality levels(level,rank)
      where exists(select 1 from public.learning_plans p where p.user_id=learner and p.language in (tracks.track,'both'))
    ), writing as (
      select l.data->>'track' track,l.data->>'level' level,max(a.score) score
      from public.lesson_attempts a join public.lessons l on l.id=a.lesson_id
      where a.user_id=learner and a.status in ('passed','retry') group by 1,2
    ), speaking as (
      select l.data->>'track' track,l.data->>'level' level,
        max(least((a.feedback->>'pronunciation')::int,(a.feedback->>'fluency')::int,(a.feedback->>'content')::int)) score
      from public.speaking_attempts a join public.lessons l on l.id=a.lesson_id
      where a.user_id=learner and a.feedback->>'understandable'='true' group by 1,2
    ), listening as (
      select l.data->>'track' track,l.data->>'level' level,count(*) filter(where c.correct) passed
      from learning_private.listening_checks c join public.lessons l on l.id=c.lesson_id
      where c.user_id=learner group by 1,2
    ), knowledge as (
      select l.data->>'track' track,l.data->>'level' level,q->>'skill' skill,count(*) total,
        round(100.0*count(*) filter(where w.result->'answers'->(q->>'id')->'selected'=w.result->'answers'->(q->>'id')->'correct')/count(*)) score
      from learning_private.weekly_quizzes w cross join lateral jsonb_array_elements(w.questions) q
      join public.lessons l on l.id=q->>'lessonId'
      where w.user_id=learner and w.result is not null and q->>'skill' in ('reading','grammar','vocabulary')
      group by 1,2,3
    ), evidence as (
      select b.*,w.score writing,s.score speaking,coalesce(c.passed,0) listening,
        (select score from knowledge k where (k.track,k.level,k.skill)=(b.track,b.level,'reading') and k.total>=5) reading,
        (select score from knowledge k where (k.track,k.level,k.skill)=(b.track,b.level,'grammar') and k.total>=5) grammar,
        (select score from knowledge k where (k.track,k.level,k.skill)=(b.track,b.level,'vocabulary') and k.total>=5) vocabulary
      from bands b left join writing w using(track,level) left join speaking s using(track,level) left join listening c using(track,level)
    )
    select coalesce(jsonb_agg(to_jsonb(e) || jsonb_build_object('met',
      coalesce(writing>=80 and speaking>=80 and listening>=2 and reading>=80 and grammar>=80 and vocabulary>=80,false))
      order by track,rank),'[]') from evidence e
  );
end;
$$;
revoke execute on function public.study_proficiency() from public,anon,authenticated;
grant execute on function public.study_proficiency() to authenticated;
commit;
