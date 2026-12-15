-- Minimal change signals. No answer data, emails, scores or question-bank records enter the realtime publication.
create table public.app_live_signals(
 id uuid primary key default gen_random_uuid(),
 scope text not null check(scope in ('learner','content','rank','admin')),
 owner_id uuid references auth.users(id) on delete cascade,
 kind text not null,
 version bigint not null default 1,
 changed_at timestamptz not null default clock_timestamp(),
 check((scope='learner')=(owner_id is not null))
);
create unique index app_live_signals_learner_unique on public.app_live_signals(owner_id) where scope='learner';
create unique index app_live_signals_shared_unique on public.app_live_signals(scope) where owner_id is null;
alter table public.app_live_signals enable row level security;
alter table public.app_live_signals replica identity default;
revoke all on public.app_live_signals from public,anon,authenticated;
grant select on public.app_live_signals to authenticated;
create policy read_live_signals on public.app_live_signals for select to authenticated
using ((select auth.uid()) is not null and
 (scope in ('content','rank') or owner_id=(select auth.uid()) or (select public.is_content_admin())));
insert into public.app_live_signals(scope,kind) values('content','content'),('rank','ranking'),('admin','content');

create function learning_private.live_signal(scope_key text,learner uuid,kind_key text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if scope_key='learner' and learner is not null then
   insert into public.app_live_signals(scope,owner_id,kind) values(scope_key,learner,kind_key)
   on conflict(owner_id) where scope='learner' do update set kind=excluded.kind,version=public.app_live_signals.version+1,changed_at=clock_timestamp();
 elsif scope_key in ('content','rank','admin') and learner is null then
   -- Rank changes are bursts of tiny invalidations, not a lock on every student's finish.
   if scope_key='rank' then
     if not pg_try_advisory_xact_lock(hashtextextended('brahmastra-live-rank',11837)) then return;end if;
     update public.app_live_signals set kind=kind_key,version=version+1,changed_at=clock_timestamp()
     where scope=scope_key and changed_at<clock_timestamp()-interval '1 second';
   else
     update public.app_live_signals set kind=kind_key,version=version+1,changed_at=clock_timestamp() where scope=scope_key;
   end if;
 end if;
exception when others then
 -- A signal is a hint, not a requirement for saving the authoritative learning result.
 raise warning 'Brahmastra change signal unavailable';
end $$;
revoke all on function learning_private.live_signal(text,uuid,text) from public,anon,authenticated;

create function learning_private.live_user_change()
returns trigger language plpgsql security definer set search_path='' as $$
declare learner uuid; ranking boolean:=false;
begin
 if tg_op='DELETE' then learner:=old.user_id;else learner:=new.user_id;end if;
 if tg_table_name in ('practice_attempts','timed_challenge_attempts','master_attempts','placement_attempts') and tg_op='UPDATE' then
   if old.finished_at is not distinct from new.finished_at then return new;end if;
 end if;
 if tg_table_name='practice_progress' and tg_op='UPDATE' then
   if old.current_step is not distinct from new.current_step and old.placed is not distinct from new.placed then return new;end if;
 end if;
 if learner is not null and exists(select 1 from auth.users where id=learner) then
   perform learning_private.live_signal('learner',learner,'progress');
 end if;
 if tg_table_name='learning_plans' or tg_table_name='quiz_results' then ranking:=true;
 elsif tg_table_name in ('practice_attempts','timed_challenge_attempts') then
   if tg_op='DELETE' then ranking:=old.finished_at is not null;else ranking:=new.finished_at is not null;end if;
 end if;
 if ranking then perform learning_private.live_signal('rank',null,'ranking');end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
revoke all on function learning_private.live_user_change() from public,anon,authenticated;

create function learning_private.live_shared_change()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform learning_private.live_signal('admin',null,'content');
 if tg_argv[0]='shared' then
   perform learning_private.live_signal('content',null,case when tg_table_name='vocabulary' then 'vocabulary' else 'content' end);
 end if;
 return null;
end $$;
revoke all on function learning_private.live_shared_change() from public,anon,authenticated;
create trigger live_shared_editions after insert or update or delete on learning_private.shared_editions for each statement execute function learning_private.live_shared_change('shared');
create trigger live_shared_words after insert or update or delete on learning_private.shared_words for each statement execute function learning_private.live_shared_change('shared');
create trigger live_current_affairs_editions after insert or update or delete on learning_private.current_affairs_editions for each statement execute function learning_private.live_shared_change('shared');
create trigger live_vocabulary after insert or update or delete on public.vocabulary for each statement execute function learning_private.live_shared_change('shared');
create trigger live_articles after insert or update or delete on public.articles for each statement execute function learning_private.live_shared_change('shared');
create trigger live_lessons after insert or update or delete on public.lessons for each statement execute function learning_private.live_shared_change('shared');
create trigger live_word_course_words after insert or update or delete on public.word_course_words for each statement execute function learning_private.live_shared_change('shared');
create trigger live_editorial_entries after insert or update or delete on learning_private.editorial_entries for each statement execute function learning_private.live_shared_change('admin');
create trigger live_generation_settings after insert or update or delete on learning_private.generation_settings for each statement execute function learning_private.live_shared_change('admin');
create trigger live_generation_runs after insert or update or delete on learning_private.generation_runs for each statement execute function learning_private.live_shared_change('admin');
create trigger live_practice_bank after insert or update or delete on learning_private.practice_bank for each statement execute function learning_private.live_shared_change('admin');
create trigger live_practice_generation_runs after insert or update or delete on learning_private.practice_generation_runs for each statement execute function learning_private.live_shared_change('admin');
create trigger live_smart_practice_jobs after insert or update or delete on learning_private.smart_practice_jobs for each statement execute function learning_private.live_shared_change('admin');
create trigger live_smart_practice_settings after insert or update or delete on learning_private.smart_practice_settings for each statement execute function learning_private.live_shared_change('admin');
create trigger live_smart_gemini_calls after insert or update or delete on learning_private.smart_gemini_calls for each statement execute function learning_private.live_shared_change('admin');
create trigger live_smart_gemini_limits after insert or update or delete on learning_private.smart_gemini_limits for each statement execute function learning_private.live_shared_change('admin');
create trigger live_gemini_usage after insert or update or delete on learning_private.gemini_usage for each statement execute function learning_private.live_shared_change('admin');
create trigger live_content_admins after insert or update or delete on learning_private.content_admins for each statement execute function learning_private.live_shared_change('admin');
create trigger live_registrations after insert or delete or update of last_sign_in_at on auth.users for each statement execute function learning_private.live_shared_change('admin');
create trigger live_learning_plans after insert or update or delete on public.learning_plans for each row execute function learning_private.live_user_change();
create trigger live_profiles after insert or update or delete on public.profiles for each row execute function learning_private.live_user_change();
create trigger live_reminders after insert or update or delete on public.reminders for each row execute function learning_private.live_user_change();
create trigger live_word_reviews after insert or update or delete on public.word_reviews for each row execute function learning_private.live_user_change();
create trigger live_quiz_results after insert or update or delete on public.quiz_results for each row execute function learning_private.live_user_change();
create trigger live_word_course_progress after insert or update or delete on public.word_course_progress for each row execute function learning_private.live_user_change();
create trigger live_application_writing_progress after insert or update or delete on public.application_writing_progress for each row execute function learning_private.live_user_change();
create trigger live_game_results after insert or update or delete on public.game_results for each row execute function learning_private.live_user_change();
create trigger live_course_day_progress after insert or update or delete on public.course_day_progress for each row execute function learning_private.live_user_change();
create trigger live_offline_learning_activity after insert or update or delete on public.offline_learning_activity for each row execute function learning_private.live_user_change();
create trigger live_daily_word_learning after insert or update or delete on learning_private.daily_word_learning for each row execute function learning_private.live_user_change();
create trigger live_daily_word_tests after insert or update or delete on learning_private.daily_word_tests for each row execute function learning_private.live_user_change();
create trigger live_daily_knowledge_learning after insert or update or delete on learning_private.daily_knowledge_learning for each row execute function learning_private.live_user_change();
create trigger live_mistake_reviews after insert or update or delete on learning_private.mistake_reviews for each row execute function learning_private.live_user_change();
create trigger live_current_affairs_answers after insert or update or delete on learning_private.current_affairs_answers for each row execute function learning_private.live_user_change();
create trigger live_practice_progress after insert or update of current_step,placed or delete on learning_private.practice_progress for each row execute function learning_private.live_user_change();
create trigger live_practice_attempts after insert or update of finished_at or delete on learning_private.practice_attempts for each row execute function learning_private.live_user_change();
create trigger live_placement_attempts after insert or update of finished_at or delete on learning_private.placement_attempts for each row execute function learning_private.live_user_change();
create trigger live_timed_challenge_attempts after insert or update of finished_at or delete on learning_private.timed_challenge_attempts for each row execute function learning_private.live_user_change();
create trigger live_master_attempts after insert or update of finished_at or delete on learning_private.master_attempts for each row execute function learning_private.live_user_change();
-- On hosted Supabase publish ONLY the narrow signal table. PGlite has no realtime publication.
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='app_live_signals') then
  execute 'alter publication supabase_realtime add table public.app_live_signals';
 end if;
end $$;

create table learning_private.app_online_presence(
 user_id uuid primary key references auth.users(id) on delete cascade,
 last_seen timestamptz not null default now()
);
alter table learning_private.app_online_presence enable row level security;
revoke all on learning_private.app_online_presence from public,anon,authenticated;
create index app_online_presence_seen_idx on learning_private.app_online_presence(last_seen desc);
create function public.app_presence_heartbeat()
returns void language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); moment timestamptz:=clock_timestamp();
begin
 perform learning_private.require_learner(learner);
 insert into learning_private.app_online_presence(user_id,last_seen) values(learner,moment)
 on conflict(user_id) do update set last_seen=excluded.last_seen
 where learning_private.app_online_presence.last_seen<excluded.last_seen-interval '30 seconds';
end $$;
create function public.admin_online_learners()
returns integer language plpgsql stable security definer set search_path='' as $$
begin
 perform learning_private.require_editor();
 return (select count(*)::integer from learning_private.app_online_presence a join public.learning_plans p on p.user_id=a.user_id
 where a.last_seen>=now()-interval '2 minutes' and not exists(select 1 from learning_private.content_admins c where c.user_id=a.user_id));
end $$;
revoke all on function public.app_presence_heartbeat(),public.admin_online_learners() from public,anon;
grant execute on function public.app_presence_heartbeat(),public.admin_online_learners() to authenticated;
