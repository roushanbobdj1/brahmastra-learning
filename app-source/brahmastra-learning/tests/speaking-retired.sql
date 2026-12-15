do $$
begin
 if to_regprocedure('public.study_speaking_academy()') is not null
 or to_regprocedure('public.study_mark_speaking_practice(text,text)') is not null
 or to_regprocedure('public.reserve_speaking_lab(uuid,text,text)') is not null
 or to_regprocedure('public.finish_speaking_lab(uuid,uuid)') is not null
 or to_regprocedure('public.finish_speaking_academy(uuid,uuid,text,text,text)') is not null
 then raise exception 'Retired speaking RPC still exists';end if;
 if to_regclass('learning_private.speaking_lab_attempts') is not null or to_regclass('learning_private.speaking_self_practice') is not null then raise exception 'Empty retired tables were not removed';end if;
end $$;
