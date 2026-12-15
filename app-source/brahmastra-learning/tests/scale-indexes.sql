do $$
begin
 if to_regclass('learning_private.practice_attempts_recent_history_idx') is null or to_regclass('learning_private.current_affairs_answers_day_idx') is null or to_regclass('learning_private.daily_knowledge_learning_day_idx') is null or to_regclass('learning_private.daily_word_tests_day_idx') is null or to_regclass('learning_private.daily_word_learning_word_idx') is null then raise exception 'Scale indexes missing';end if;
end $$;
