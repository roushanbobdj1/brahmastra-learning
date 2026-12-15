-- Support recent history and day-based news joins; no grading or ranking changes.
create index if not exists practice_attempts_recent_history_idx on learning_private.practice_attempts
 (user_id,(coalesce(finished_at,created_at)) desc,study_day desc,attempt_number desc,id desc);
create index if not exists current_affairs_answers_day_idx on learning_private.current_affairs_answers(day,user_id);
create index if not exists daily_knowledge_learning_day_idx on learning_private.daily_knowledge_learning(day);
create index if not exists daily_word_tests_day_idx on learning_private.daily_word_tests(day);
create index if not exists daily_word_learning_word_idx on learning_private.daily_word_learning(word_id);
