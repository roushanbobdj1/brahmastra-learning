-- Regression: reject bad AI drafts at the database boundary without creating learner records.
begin;
do $$
declare q jsonb := '{"type":"mcq","language":"en","prompt":"Choose the greeting that fits a morning meeting.","options":["Good morning","Good night","Goodbye","See you later"],"answer":0,"explanation":"Good morning fits a meeting at the beginning of the day.","revision":"Use greetings appropriate to the time.","learning_note":"A greeting can depend on the time of day."}'::jsonb;
 tr jsonb; hi jsonb; m jsonb;
begin
 if not learning_private.valid_smart_practice_draft(q,'en') then raise exception 'Valid English MCQ rejected'; end if;
 if learning_private.valid_smart_practice_draft(q||'{"options":["Good morning","Good morning!","Goodbye","See you later"]}'::jsonb,'en') then raise exception 'Duplicate normalized choice accepted'; end if;
 if learning_private.valid_smart_practice_draft(q||'{"answer":4}'::jsonb,'en') then raise exception 'Invalid answer index accepted'; end if;
 if learning_private.valid_smart_practice_draft(q||'{"revision":"नियम समझें।"}'::jsonb,'en') then raise exception 'Mixed revision accepted'; end if;
 if learning_private.valid_smart_practice_draft(q||'{"explanation":"Option 1 is correct because this is a morning greeting."}'::jsonb,'en') then raise exception 'Position-based feedback accepted'; end if;
 tr:=q||'{"type":"translation","prompt":"Translate into Hindi: I read books every day.","options":["मैं रोज़ पुस्तकें पढ़ता हूँ।","मैं रोज़ खेलता हूँ।","वह पुस्तक पढ़ती है।","हम पुस्तक खरीदते हैं।"],"explanation":"The sentence describes a repeated reading habit in the present tense."}'::jsonb;
 if not learning_private.valid_smart_practice_draft(tr,'en') then raise exception 'Valid Hindi-target translation rejected'; end if;
 if learning_private.valid_smart_practice_draft(tr||'{"prompt":"Translate into English: I read books every day."}'::jsonb,'en') then raise exception 'Wrong translation direction accepted'; end if;
 if learning_private.valid_smart_practice_draft(tr||'{"explanation":"यह रोज़ की आदत बताता है।"}'::jsonb,'en') then raise exception 'Wrong explanation language accepted'; end if;
 hi:=q||'{"language":"hi","type":"translation","prompt":"अंग्रेज़ी में अनुवाद करें: मैं रोज़ पुस्तक पढ़ता हूँ।","options":["I read a book every day.","I play every day.","She reads a book.","We buy a book."],"explanation":"वाक्य रोज़ की आदत बताता है और वर्तमान काल में है।","revision":"मूल वाक्य का भाव बनाए रखें।","learning_note":"अनुवाद में कर्ता, क्रिया और समय का ध्यान रखें।"}'::jsonb;
 if not learning_private.valid_smart_practice_draft(hi,'hi') then raise exception 'Valid English-target translation rejected'; end if;
 if learning_private.valid_smart_practice_draft(hi||'{"learning_note":"Keep the correct tense."}'::jsonb,'hi') then raise exception 'English note accepted in Hindi'; end if;
 m:=q||'{"type":"matching","pairs":[{"left":"book","right":"written work"},{"left":"chair","right":"seat"},{"left":"river","right":"flowing water"}]}'::jsonb;
 if not learning_private.valid_smart_practice_draft(m,'en') then raise exception 'Valid matching rejected'; end if;
 if learning_private.valid_smart_practice_draft(m||'{"pairs":[{"left":"book","right":"written work"},{"left":"book!","right":"seat"},{"left":"river","right":"flowing water"}]}'::jsonb,'en') then raise exception 'Duplicate matching key accepted'; end if;
 if not learning_private.valid_smart_practice_draft(q||'{"type":"arrangement","sequence":["I","read","books","daily."]}'::jsonb,'en') then raise exception 'Valid arrangement rejected'; end if;
 if learning_private.valid_smart_practice_draft(q||'{"type":"arrangement","sequence":["I","पढ़ता","books"]}'::jsonb,'en') then raise exception 'Mixed arrangement accepted'; end if;
 if not learning_private.grade_item('{"type":"mcq","value":"B"}','{"value":"B"}') or learning_private.grade_item('{"type":"mcq","value":"B"}','{"value":"A"}') then raise exception 'MCQ grading'; end if;
 if not learning_private.grade_item('{"type":"fill","value":"go","variants":["go"]}','{"value":" GO "}') or learning_private.grade_item('{"type":"fill","value":"go","variants":["go"]}','{"value":"went"}') then raise exception 'Fill grading'; end if;
 if not learning_private.grade_item('{"type":"meaning","value":"seat","variants":["seat"]}','{"value":"Seat"}') then raise exception 'Meaning grading'; end if;
 if not learning_private.grade_item('{"type":"translation","value":"मैं तैयार हूँ।","variants":["मैं तैयार हूँ।","मैं तैयार हूँ"]}','{"value":"मैं तैयार हूँ"}') or learning_private.grade_item('{"type":"translation","value":"मैं तैयार हूँ।","variants":["मैं तैयार हूँ।","मैं तैयार हूँ"]}','{"value":"वह तैयार है"}') then raise exception 'Translation grading'; end if;
 if not learning_private.grade_item('{"type":"arrangement","value":["I","read","books"]}','{"value":["I","read","books"]}') or learning_private.grade_item('{"type":"arrangement","value":["I","read","books"]}','{"value":["read","I","books"]}') then raise exception 'Arrangement grading'; end if;
 if not learning_private.grade_item('{"type":"matching","value":{"a":"one","b":"two"}}','{"value":{"b":"two","a":"one"}}') or learning_private.grade_item('{"type":"matching","value":{"a":"one","b":"two"}}','{"value":{"a":"two","b":"one"}}') then raise exception 'Matching grading'; end if;
 if has_function_privilege('anon','learning_private.valid_smart_practice_draft(jsonb,text)','execute') or has_function_privilege('authenticated','learning_private.valid_smart_practice_draft(jsonb,text)','execute') then raise exception 'Internal validation exposed'; end if;
end $$;
-- Saved items must keep their assigned answer even after an admin edits the bank.
insert into auth.users(id,email) values('b7000000-0000-4000-8000-000000000001','practice-snapshot-test@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
values('b7000000-0000-4000-8000-000000000001','Snapshot Test','en','both','Beginner','Master',90,10,false);
select set_config('request.jwt.claim.sub','b7000000-0000-4000-8000-000000000001',true);
do $$
declare a uuid; item jsonb; feedback jsonb;
begin
 insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
 values('test-snapshot-guard',1,'en','{"type":"mcq","language":"en","prompt":"Which fruit is red in this example?","options":["Apple","Banana","Pear","Grape"],"explanation":"The example identifies an apple.","revision":"Review the fruit names."}','{"type":"mcq","value":"Apple"}','test');
 select learning_private.public_item(question)||jsonb_build_object('id',id) into item from learning_private.practice_bank where id='test-snapshot-guard';
 insert into learning_private.practice_attempts(user_id,study_day,step_number,attempt_number,items,total)
 values(auth.uid(),current_date,1,1,jsonb_build_array(item),10) returning id into a;
 update learning_private.practice_bank set question=question||'{"prompt":"Which fruit is yellow in this example?","explanation":"The example identifies a banana."}'::jsonb,solution='{"type":"mcq","value":"Banana"}' where id='test-snapshot-guard';
 feedback:=public.answer_practice(a,'test-snapshot-guard','{"value":"Apple"}'::jsonb);
 if feedback->>'correct'<>'true' or feedback->>'solution'<>'Apple' then raise exception 'Assigned answer changed after bank edit'; end if;
 if public.answer_practice(a,'test-snapshot-guard','{"value":"Banana"}'::jsonb) is distinct from feedback then raise exception 'Saved feedback changed on duplicate answer'; end if;
end $$;
rollback;
