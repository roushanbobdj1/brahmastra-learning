begin;

-- A step is a curriculum position, never permission to sample the whole tier.
create or replace function learning_private.practice_day_limit(step_key integer)
returns integer language sql immutable set search_path = '' as $$
  select case when step_key between 1 and 10 then 1 + (step_key-1)*29/9
    when step_key between 11 and 30 then greatest(3,1+(step_key-11)*29/19)
    when step_key between 31 and 60 then greatest(3,1+(step_key-31)*29/29)
    when step_key between 61 and 100 then greatest(3,1+(step_key-61)*29/39)
    when step_key between 101 and 150 then greatest(3,1+(step_key-101)*29/49) end;
$$;

-- Supplemental recognition tasks keep even a 60-minute first session inside
-- first-step skills. No translation, sentence ordering or advanced vocabulary.
insert into learning_private.practice_bank(id,step_number,language,question,solution,source) values
('basic-en-lower-A',1,'en','{"type": "mcq", "language": "en", "prompt": "“A” ka small letter chuno.", "options": ["a", "b", "d"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "A ka small letter a hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "a"}'::jsonb,'fundamentals'),
('basic-en-upper-A',1,'en','{"type": "mcq", "language": "en", "prompt": "“a” ka capital letter chuno.", "options": ["A", "B", "D"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "a ka capital letter A hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "A"}'::jsonb,'fundamentals'),
('basic-en-find-A',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: A", "options": ["A", "B", "D"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter A hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "A"}'::jsonb,'fundamentals'),
('basic-en-lower-B',1,'en','{"type": "mcq", "language": "en", "prompt": "“B” ka small letter chuno.", "options": ["b", "c", "e"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "B ka small letter b hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "b"}'::jsonb,'fundamentals'),
('basic-en-upper-B',1,'en','{"type": "mcq", "language": "en", "prompt": "“b” ka capital letter chuno.", "options": ["B", "C", "E"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "b ka capital letter B hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "B"}'::jsonb,'fundamentals'),
('basic-en-find-B',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: B", "options": ["B", "C", "E"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter B hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "B"}'::jsonb,'fundamentals'),
('basic-en-lower-C',1,'en','{"type": "mcq", "language": "en", "prompt": "“C” ka small letter chuno.", "options": ["c", "d", "f"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "C ka small letter c hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "c"}'::jsonb,'fundamentals'),
('basic-en-upper-C',1,'en','{"type": "mcq", "language": "en", "prompt": "“c” ka capital letter chuno.", "options": ["C", "D", "F"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "c ka capital letter C hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "C"}'::jsonb,'fundamentals'),
('basic-en-find-C',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: C", "options": ["C", "D", "F"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter C hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "C"}'::jsonb,'fundamentals'),
('basic-en-lower-D',1,'en','{"type": "mcq", "language": "en", "prompt": "“D” ka small letter chuno.", "options": ["d", "e", "g"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "D ka small letter d hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "d"}'::jsonb,'fundamentals'),
('basic-en-upper-D',1,'en','{"type": "mcq", "language": "en", "prompt": "“d” ka capital letter chuno.", "options": ["D", "E", "G"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "d ka capital letter D hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "D"}'::jsonb,'fundamentals'),
('basic-en-find-D',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: D", "options": ["D", "E", "G"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter D hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "D"}'::jsonb,'fundamentals'),
('basic-en-lower-E',1,'en','{"type": "mcq", "language": "en", "prompt": "“E” ka small letter chuno.", "options": ["e", "f", "h"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "E ka small letter e hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "e"}'::jsonb,'fundamentals'),
('basic-en-upper-E',1,'en','{"type": "mcq", "language": "en", "prompt": "“e” ka capital letter chuno.", "options": ["E", "F", "H"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "e ka capital letter E hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "E"}'::jsonb,'fundamentals'),
('basic-en-find-E',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: E", "options": ["E", "F", "H"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter E hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "E"}'::jsonb,'fundamentals'),
('basic-en-lower-F',1,'en','{"type": "mcq", "language": "en", "prompt": "“F” ka small letter chuno.", "options": ["f", "g", "i"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "F ka small letter f hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "f"}'::jsonb,'fundamentals'),
('basic-en-upper-F',1,'en','{"type": "mcq", "language": "en", "prompt": "“f” ka capital letter chuno.", "options": ["F", "G", "I"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "f ka capital letter F hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "F"}'::jsonb,'fundamentals'),
('basic-en-find-F',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: F", "options": ["F", "G", "I"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter F hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "F"}'::jsonb,'fundamentals'),
('basic-en-lower-G',1,'en','{"type": "mcq", "language": "en", "prompt": "“G” ka small letter chuno.", "options": ["g", "h", "j"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "G ka small letter g hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "g"}'::jsonb,'fundamentals'),
('basic-en-upper-G',1,'en','{"type": "mcq", "language": "en", "prompt": "“g” ka capital letter chuno.", "options": ["G", "H", "J"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "g ka capital letter G hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "G"}'::jsonb,'fundamentals'),
('basic-en-find-G',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: G", "options": ["G", "H", "J"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter G hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "G"}'::jsonb,'fundamentals'),
('basic-en-lower-H',1,'en','{"type": "mcq", "language": "en", "prompt": "“H” ka small letter chuno.", "options": ["h", "i", "k"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "H ka small letter h hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "h"}'::jsonb,'fundamentals'),
('basic-en-upper-H',1,'en','{"type": "mcq", "language": "en", "prompt": "“h” ka capital letter chuno.", "options": ["H", "I", "K"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "h ka capital letter H hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "H"}'::jsonb,'fundamentals'),
('basic-en-find-H',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: H", "options": ["H", "I", "K"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter H hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "H"}'::jsonb,'fundamentals'),
('basic-en-lower-I',1,'en','{"type": "mcq", "language": "en", "prompt": "“I” ka small letter chuno.", "options": ["i", "j", "l"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "I ka small letter i hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "i"}'::jsonb,'fundamentals'),
('basic-en-upper-I',1,'en','{"type": "mcq", "language": "en", "prompt": "“i” ka capital letter chuno.", "options": ["I", "J", "L"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "i ka capital letter I hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "I"}'::jsonb,'fundamentals'),
('basic-en-find-I',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: I", "options": ["I", "J", "L"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter I hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "I"}'::jsonb,'fundamentals'),
('basic-en-lower-J',1,'en','{"type": "mcq", "language": "en", "prompt": "“J” ka small letter chuno.", "options": ["j", "k", "m"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "J ka small letter j hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "j"}'::jsonb,'fundamentals'),
('basic-en-upper-J',1,'en','{"type": "mcq", "language": "en", "prompt": "“j” ka capital letter chuno.", "options": ["J", "K", "M"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "j ka capital letter J hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "J"}'::jsonb,'fundamentals'),
('basic-en-find-J',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: J", "options": ["J", "K", "M"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter J hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "J"}'::jsonb,'fundamentals'),
('basic-en-lower-K',1,'en','{"type": "mcq", "language": "en", "prompt": "“K” ka small letter chuno.", "options": ["k", "l", "n"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "K ka small letter k hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "k"}'::jsonb,'fundamentals'),
('basic-en-upper-K',1,'en','{"type": "mcq", "language": "en", "prompt": "“k” ka capital letter chuno.", "options": ["K", "L", "N"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "k ka capital letter K hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "K"}'::jsonb,'fundamentals'),
('basic-en-find-K',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: K", "options": ["K", "L", "N"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter K hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "K"}'::jsonb,'fundamentals'),
('basic-en-lower-L',1,'en','{"type": "mcq", "language": "en", "prompt": "“L” ka small letter chuno.", "options": ["l", "m", "o"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "L ka small letter l hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "l"}'::jsonb,'fundamentals'),
('basic-en-upper-L',1,'en','{"type": "mcq", "language": "en", "prompt": "“l” ka capital letter chuno.", "options": ["L", "M", "O"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "l ka capital letter L hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "L"}'::jsonb,'fundamentals'),
('basic-en-find-L',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: L", "options": ["L", "M", "O"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter L hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "L"}'::jsonb,'fundamentals'),
('basic-en-lower-M',1,'en','{"type": "mcq", "language": "en", "prompt": "“M” ka small letter chuno.", "options": ["m", "n", "p"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "M ka small letter m hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "m"}'::jsonb,'fundamentals'),
('basic-en-upper-M',1,'en','{"type": "mcq", "language": "en", "prompt": "“m” ka capital letter chuno.", "options": ["M", "N", "P"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "m ka capital letter M hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "M"}'::jsonb,'fundamentals'),
('basic-en-find-M',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: M", "options": ["M", "N", "P"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter M hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "M"}'::jsonb,'fundamentals'),
('basic-en-lower-N',1,'en','{"type": "mcq", "language": "en", "prompt": "“N” ka small letter chuno.", "options": ["n", "o", "q"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "N ka small letter n hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "n"}'::jsonb,'fundamentals'),
('basic-en-upper-N',1,'en','{"type": "mcq", "language": "en", "prompt": "“n” ka capital letter chuno.", "options": ["N", "O", "Q"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "n ka capital letter N hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "N"}'::jsonb,'fundamentals'),
('basic-en-find-N',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: N", "options": ["N", "O", "Q"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter N hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "N"}'::jsonb,'fundamentals'),
('basic-en-lower-O',1,'en','{"type": "mcq", "language": "en", "prompt": "“O” ka small letter chuno.", "options": ["o", "p", "r"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "O ka small letter o hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "o"}'::jsonb,'fundamentals'),
('basic-en-upper-O',1,'en','{"type": "mcq", "language": "en", "prompt": "“o” ka capital letter chuno.", "options": ["O", "P", "R"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "o ka capital letter O hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "O"}'::jsonb,'fundamentals'),
('basic-en-find-O',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: O", "options": ["O", "P", "R"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter O hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "O"}'::jsonb,'fundamentals'),
('basic-en-lower-P',1,'en','{"type": "mcq", "language": "en", "prompt": "“P” ka small letter chuno.", "options": ["p", "q", "s"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "P ka small letter p hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "p"}'::jsonb,'fundamentals'),
('basic-en-upper-P',1,'en','{"type": "mcq", "language": "en", "prompt": "“p” ka capital letter chuno.", "options": ["P", "Q", "S"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "p ka capital letter P hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "P"}'::jsonb,'fundamentals'),
('basic-en-find-P',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: P", "options": ["P", "Q", "S"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter P hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "P"}'::jsonb,'fundamentals'),
('basic-en-lower-Q',1,'en','{"type": "mcq", "language": "en", "prompt": "“Q” ka small letter chuno.", "options": ["q", "r", "t"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "Q ka small letter q hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "q"}'::jsonb,'fundamentals'),
('basic-en-upper-Q',1,'en','{"type": "mcq", "language": "en", "prompt": "“q” ka capital letter chuno.", "options": ["Q", "R", "T"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "q ka capital letter Q hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "Q"}'::jsonb,'fundamentals'),
('basic-en-find-Q',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: Q", "options": ["Q", "R", "T"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter Q hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "Q"}'::jsonb,'fundamentals'),
('basic-en-lower-R',1,'en','{"type": "mcq", "language": "en", "prompt": "“R” ka small letter chuno.", "options": ["r", "s", "u"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "R ka small letter r hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "r"}'::jsonb,'fundamentals'),
('basic-en-upper-R',1,'en','{"type": "mcq", "language": "en", "prompt": "“r” ka capital letter chuno.", "options": ["R", "S", "U"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "r ka capital letter R hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "R"}'::jsonb,'fundamentals'),
('basic-en-find-R',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: R", "options": ["R", "S", "U"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter R hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "R"}'::jsonb,'fundamentals'),
('basic-en-lower-S',1,'en','{"type": "mcq", "language": "en", "prompt": "“S” ka small letter chuno.", "options": ["s", "t", "v"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "S ka small letter s hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "s"}'::jsonb,'fundamentals'),
('basic-en-upper-S',1,'en','{"type": "mcq", "language": "en", "prompt": "“s” ka capital letter chuno.", "options": ["S", "T", "V"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "s ka capital letter S hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "S"}'::jsonb,'fundamentals'),
('basic-en-find-S',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: S", "options": ["S", "T", "V"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter S hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "S"}'::jsonb,'fundamentals'),
('basic-en-lower-T',1,'en','{"type": "mcq", "language": "en", "prompt": "“T” ka small letter chuno.", "options": ["t", "u", "w"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "T ka small letter t hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "t"}'::jsonb,'fundamentals'),
('basic-en-upper-T',1,'en','{"type": "mcq", "language": "en", "prompt": "“t” ka capital letter chuno.", "options": ["T", "U", "W"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "t ka capital letter T hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "T"}'::jsonb,'fundamentals'),
('basic-en-find-T',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: T", "options": ["T", "U", "W"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter T hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "T"}'::jsonb,'fundamentals'),
('basic-en-lower-U',1,'en','{"type": "mcq", "language": "en", "prompt": "“U” ka small letter chuno.", "options": ["u", "v", "x"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "U ka small letter u hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "u"}'::jsonb,'fundamentals'),
('basic-en-upper-U',1,'en','{"type": "mcq", "language": "en", "prompt": "“u” ka capital letter chuno.", "options": ["U", "V", "X"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "u ka capital letter U hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "U"}'::jsonb,'fundamentals'),
('basic-en-find-U',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: U", "options": ["U", "V", "X"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter U hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "U"}'::jsonb,'fundamentals'),
('basic-en-lower-V',1,'en','{"type": "mcq", "language": "en", "prompt": "“V” ka small letter chuno.", "options": ["v", "w", "y"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "V ka small letter v hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "v"}'::jsonb,'fundamentals'),
('basic-en-upper-V',1,'en','{"type": "mcq", "language": "en", "prompt": "“v” ka capital letter chuno.", "options": ["V", "W", "Y"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "v ka capital letter V hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "V"}'::jsonb,'fundamentals'),
('basic-en-find-V',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: V", "options": ["V", "W", "Y"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter V hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "V"}'::jsonb,'fundamentals'),
('basic-en-lower-W',1,'en','{"type": "mcq", "language": "en", "prompt": "“W” ka small letter chuno.", "options": ["w", "x", "z"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "W ka small letter w hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "w"}'::jsonb,'fundamentals'),
('basic-en-upper-W',1,'en','{"type": "mcq", "language": "en", "prompt": "“w” ka capital letter chuno.", "options": ["W", "X", "Z"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "w ka capital letter W hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "W"}'::jsonb,'fundamentals'),
('basic-en-find-W',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: W", "options": ["W", "X", "Z"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter W hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "W"}'::jsonb,'fundamentals'),
('basic-en-lower-X',1,'en','{"type": "mcq", "language": "en", "prompt": "“X” ka small letter chuno.", "options": ["x", "y", "a"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "X ka small letter x hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "x"}'::jsonb,'fundamentals'),
('basic-en-upper-X',1,'en','{"type": "mcq", "language": "en", "prompt": "“x” ka capital letter chuno.", "options": ["X", "Y", "A"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "x ka capital letter X hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "X"}'::jsonb,'fundamentals'),
('basic-en-find-X',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: X", "options": ["X", "Y", "A"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter X hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "X"}'::jsonb,'fundamentals'),
('basic-en-lower-Y',1,'en','{"type": "mcq", "language": "en", "prompt": "“Y” ka small letter chuno.", "options": ["y", "z", "b"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "Y ka small letter y hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "y"}'::jsonb,'fundamentals'),
('basic-en-upper-Y',1,'en','{"type": "mcq", "language": "en", "prompt": "“y” ka capital letter chuno.", "options": ["Y", "Z", "B"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "y ka capital letter Y hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "Y"}'::jsonb,'fundamentals'),
('basic-en-find-Y',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: Y", "options": ["Y", "Z", "B"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter Y hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "Y"}'::jsonb,'fundamentals'),
('basic-en-lower-Z',1,'en','{"type": "mcq", "language": "en", "prompt": "“Z” ka small letter chuno.", "options": ["z", "a", "c"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "Z ka small letter z hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "z"}'::jsonb,'fundamentals'),
('basic-en-upper-Z',1,'en','{"type": "mcq", "language": "en", "prompt": "“z” ka capital letter chuno.", "options": ["Z", "A", "C"], "skill": "en-letter-case", "curriculum_day": 0, "policy_version": 2, "explanation": "z ka capital letter Z hai.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "Z"}'::jsonb,'fundamentals'),
('basic-en-find-Z',1,'en','{"type": "mcq", "language": "en", "prompt": "Yahi letter chuno: Z", "options": ["Z", "A", "C"], "skill": "en-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "Yeh English letter Z hai. Pehle ise pehchano, phir bolo.", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "Z"}'::jsonb,'fundamentals'),
('basic-hi-find-0',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: अ", "options": ["अ", "आ", "उ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर अ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "अ"}'::jsonb,'fundamentals'),
('basic-hi-kind-0',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“अ” स्वर है या व्यंजन?", "options": ["स्वर", "व्यंजन"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "अ एक स्वर है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स्वर"}'::jsonb,'fundamentals'),
('basic-hi-find-1',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: आ", "options": ["आ", "इ", "ऊ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर आ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "आ"}'::jsonb,'fundamentals'),
('basic-hi-kind-1',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“आ” स्वर है या व्यंजन?", "options": ["स्वर", "व्यंजन"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "आ एक स्वर है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स्वर"}'::jsonb,'fundamentals'),
('basic-hi-find-2',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: इ", "options": ["इ", "ई", "ऋ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर इ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "इ"}'::jsonb,'fundamentals'),
('basic-hi-kind-2',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“इ” स्वर है या व्यंजन?", "options": ["स्वर", "व्यंजन"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "इ एक स्वर है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स्वर"}'::jsonb,'fundamentals'),
('basic-hi-find-3',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ई", "options": ["ई", "उ", "ए"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ई है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ई"}'::jsonb,'fundamentals'),
('basic-hi-kind-3',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ई” स्वर है या व्यंजन?", "options": ["स्वर", "व्यंजन"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ई एक स्वर है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स्वर"}'::jsonb,'fundamentals'),
('basic-hi-find-4',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: उ", "options": ["उ", "ऊ", "ऐ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर उ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "उ"}'::jsonb,'fundamentals'),
('basic-hi-kind-4',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“उ” स्वर है या व्यंजन?", "options": ["स्वर", "व्यंजन"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "उ एक स्वर है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स्वर"}'::jsonb,'fundamentals'),
('basic-hi-find-5',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ऊ", "options": ["ऊ", "ऋ", "ओ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ऊ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ऊ"}'::jsonb,'fundamentals'),
('basic-hi-kind-5',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ऊ” स्वर है या व्यंजन?", "options": ["स्वर", "व्यंजन"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ऊ एक स्वर है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स्वर"}'::jsonb,'fundamentals'),
('basic-hi-find-6',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ऋ", "options": ["ऋ", "ए", "औ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ऋ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ऋ"}'::jsonb,'fundamentals'),
('basic-hi-kind-6',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ऋ” स्वर है या व्यंजन?", "options": ["स्वर", "व्यंजन"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ऋ एक स्वर है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स्वर"}'::jsonb,'fundamentals'),
('basic-hi-find-7',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ए", "options": ["ए", "ऐ", "क"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ए है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ए"}'::jsonb,'fundamentals'),
('basic-hi-kind-7',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ए” स्वर है या व्यंजन?", "options": ["स्वर", "व्यंजन"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ए एक स्वर है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स्वर"}'::jsonb,'fundamentals'),
('basic-hi-find-8',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ऐ", "options": ["ऐ", "ओ", "ख"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ऐ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ऐ"}'::jsonb,'fundamentals'),
('basic-hi-kind-8',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ऐ” स्वर है या व्यंजन?", "options": ["स्वर", "व्यंजन"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ऐ एक स्वर है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स्वर"}'::jsonb,'fundamentals'),
('basic-hi-find-9',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ओ", "options": ["ओ", "औ", "ग"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ओ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ओ"}'::jsonb,'fundamentals'),
('basic-hi-kind-9',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ओ” स्वर है या व्यंजन?", "options": ["स्वर", "व्यंजन"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ओ एक स्वर है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स्वर"}'::jsonb,'fundamentals'),
('basic-hi-find-10',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: औ", "options": ["औ", "क", "घ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर औ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "औ"}'::jsonb,'fundamentals'),
('basic-hi-kind-10',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“औ” स्वर है या व्यंजन?", "options": ["स्वर", "व्यंजन"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "औ एक स्वर है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स्वर"}'::jsonb,'fundamentals'),
('basic-hi-find-11',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: क", "options": ["क", "ख", "ङ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर क है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "क"}'::jsonb,'fundamentals'),
('basic-hi-kind-11',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“क” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "क एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-12',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ख", "options": ["ख", "ग", "च"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ख है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ख"}'::jsonb,'fundamentals'),
('basic-hi-kind-12',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ख” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ख एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-13',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ग", "options": ["ग", "घ", "छ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ग है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ग"}'::jsonb,'fundamentals'),
('basic-hi-kind-13',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ग” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ग एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-14',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: घ", "options": ["घ", "ङ", "ज"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर घ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "घ"}'::jsonb,'fundamentals'),
('basic-hi-kind-14',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“घ” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "घ एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-15',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ङ", "options": ["ङ", "च", "झ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ङ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ङ"}'::jsonb,'fundamentals'),
('basic-hi-kind-15',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ङ” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ङ एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-16',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: च", "options": ["च", "छ", "ञ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर च है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "च"}'::jsonb,'fundamentals'),
('basic-hi-kind-16',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“च” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "च एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-17',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: छ", "options": ["छ", "ज", "ट"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर छ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "छ"}'::jsonb,'fundamentals'),
('basic-hi-kind-17',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“छ” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "छ एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-18',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ज", "options": ["ज", "झ", "ठ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ज है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ज"}'::jsonb,'fundamentals'),
('basic-hi-kind-18',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ज” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ज एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-19',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: झ", "options": ["झ", "ञ", "ड"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर झ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "झ"}'::jsonb,'fundamentals'),
('basic-hi-kind-19',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“झ” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "झ एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-20',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ञ", "options": ["ञ", "ट", "ढ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ञ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ञ"}'::jsonb,'fundamentals'),
('basic-hi-kind-20',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ञ” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ञ एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-21',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ट", "options": ["ट", "ठ", "ण"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ट है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ट"}'::jsonb,'fundamentals'),
('basic-hi-kind-21',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ट” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ट एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-22',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ठ", "options": ["ठ", "ड", "त"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ठ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ठ"}'::jsonb,'fundamentals'),
('basic-hi-kind-22',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ठ” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ठ एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-23',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ड", "options": ["ड", "ढ", "थ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ड है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ड"}'::jsonb,'fundamentals'),
('basic-hi-kind-23',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ड” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ड एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-24',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ढ", "options": ["ढ", "ण", "द"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ढ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ढ"}'::jsonb,'fundamentals'),
('basic-hi-kind-24',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ढ” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ढ एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-25',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ण", "options": ["ण", "त", "ध"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ण है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ण"}'::jsonb,'fundamentals'),
('basic-hi-kind-25',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ण” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ण एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-26',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: त", "options": ["त", "थ", "न"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर त है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "त"}'::jsonb,'fundamentals'),
('basic-hi-kind-26',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“त” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "त एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-27',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: थ", "options": ["थ", "द", "प"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर थ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "थ"}'::jsonb,'fundamentals'),
('basic-hi-kind-27',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“थ” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "थ एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-28',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: द", "options": ["द", "ध", "फ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर द है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "द"}'::jsonb,'fundamentals'),
('basic-hi-kind-28',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“द” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "द एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-29',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ध", "options": ["ध", "न", "ब"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ध है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ध"}'::jsonb,'fundamentals'),
('basic-hi-kind-29',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ध” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ध एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-30',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: न", "options": ["न", "प", "भ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर न है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "न"}'::jsonb,'fundamentals'),
('basic-hi-kind-30',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“न” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "न एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-31',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: प", "options": ["प", "फ", "म"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर प है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "प"}'::jsonb,'fundamentals'),
('basic-hi-kind-31',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“प” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "प एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-32',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: फ", "options": ["फ", "ब", "य"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर फ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "फ"}'::jsonb,'fundamentals'),
('basic-hi-kind-32',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“फ” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "फ एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-33',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ब", "options": ["ब", "भ", "र"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ब है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ब"}'::jsonb,'fundamentals'),
('basic-hi-kind-33',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ब” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ब एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-34',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: भ", "options": ["भ", "म", "ल"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर भ है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "भ"}'::jsonb,'fundamentals'),
('basic-hi-kind-34',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“भ” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "भ एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-35',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: म", "options": ["म", "य", "व"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर म है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "म"}'::jsonb,'fundamentals'),
('basic-hi-kind-35',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“म” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "म एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-36',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: य", "options": ["य", "र", "श"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर य है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "य"}'::jsonb,'fundamentals'),
('basic-hi-kind-36',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“य” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "य एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-37',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: र", "options": ["र", "ल", "ष"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर र है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "र"}'::jsonb,'fundamentals'),
('basic-hi-kind-37',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“र” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "र एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-38',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ल", "options": ["ल", "व", "स"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ल है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ल"}'::jsonb,'fundamentals'),
('basic-hi-kind-38',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ल” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ल एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-39',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: व", "options": ["व", "श", "ह"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर व है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व"}'::jsonb,'fundamentals'),
('basic-hi-kind-39',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“व” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "व एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-40',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: श", "options": ["श", "ष", "अ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर श है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "श"}'::jsonb,'fundamentals'),
('basic-hi-kind-40',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“श” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "श एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-41',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ष", "options": ["ष", "स", "आ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ष है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ष"}'::jsonb,'fundamentals'),
('basic-hi-kind-41',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ष” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ष एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-42',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: स", "options": ["स", "ह", "इ"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर स है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "स"}'::jsonb,'fundamentals'),
('basic-hi-kind-42',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“स” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "स एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals'),
('basic-hi-find-43',1,'hi','{"type": "mcq", "language": "hi", "prompt": "यही अक्षर चुनें: ह", "options": ["ह", "अ", "ई"], "skill": "hi-letter-recognition", "curriculum_day": 0, "policy_version": 2, "explanation": "यह अक्षर ह है। पहले इसका आकार ध्यान से पहचानें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "ह"}'::jsonb,'fundamentals'),
('basic-hi-kind-43',1,'hi','{"type": "mcq", "language": "hi", "prompt": "“ह” स्वर है या व्यंजन?", "options": ["व्यंजन", "स्वर"], "skill": "hi-letter-groups", "curriculum_day": 0, "policy_version": 2, "explanation": "ह एक व्यंजन है। स्वर और व्यंजन के दो समूह याद करें।", "revision": "Read the letter carefully. / अक्षर को ध्यान से पहचानें।"}'::jsonb,'{"type": "mcq", "value": "व्यंजन"}'::jsonb,'fundamentals')
on conflict (id) do nothing;

-- Unknown/legacy generated content has no verified curriculum position.
-- It remains in the bank but is ineligible until reviewed or regenerated.
create or replace function learning_private.practice_candidates(step_key integer, lang_key text)
returns table(id text, question jsonb, solution jsonb, source text, curriculum_day integer, skill text)
language sql stable set search_path = '' as $$
  with positioned as (
    select b.*,
      case when b.source='fundamentals' then 0
        when b.id ~ '^starter-[0-9]+-(en|hi)-[bfiam]-[0-9]+-[0-9]+$'
          then substring(b.id from '^starter-[0-9]+-(?:en|hi)-[bfiam]-([0-9]+)-')::integer
        when b.source='curated-lexicon' then 15
        when b.question->>'policy_version'='2' and b.question->>'curriculum_day' ~ '^[0-9]{1,2}$'
          then (b.question->>'curriculum_day')::integer end as day_number
    from learning_private.practice_bank b
    where b.published and b.language=lang_key and
      (b.step_number between greatest(learning_private.step_for_level(learning_private.level_for_step(step_key)),step_key-3) and step_key
        or (step_key between 1 and 10 and b.source='fundamentals'))
  ), eligible as (
    select p.*, coalesce(nullif(p.question->>'skill',''),p.language || ':' ||
      learning_private.level_for_step(step_key) || ':' || p.day_number) as skill_key
    from positioned p
    where p.day_number between 0 and learning_private.practice_day_limit(step_key)
      and (step_key>10 or (p.source<>'curated-lexicon'
        and (p.source<>'gemini' or p.question->>'reviewed'='true')
        and (step_key>2 or p.question->>'type'='mcq')))
  )
  select distinct on (md5(lower(e.question->>'prompt'))) e.id,
    e.question || jsonb_build_object('skill',e.skill_key,'curriculum_day',e.day_number),
    e.solution,e.source,e.day_number,e.skill_key
  from eligible e order by md5(lower(e.question->>'prompt')),e.id;
$$;

-- Reserve 20% for weak skills; use more only when other safe items run out. Prefer new questions over repeating the exact
-- miss, and use recent correct responses to stop drilling a recovered skill.
create or replace function learning_private.select_practice_items(
  learner uuid, step_key integer, lang_key text, needed integer, mcq_only boolean default false)
returns table(id text, question jsonb, solution jsonb, curriculum_day integer)
language sql volatile set search_path = '' as $$
  with candidates as materialized (
    select * from learning_private.practice_candidates(step_key,lang_key)
    where not mcq_only or question->>'type'='mcq'
  ), observations as materialized (
    select item->>'id' as item_id,md5(lower(item->>'prompt')) as fingerprint,
      coalesce(item->>'skill',b.language || ':' || learning_private.level_for_step(a.step_number) || ':' ||
        substring(b.id from '^starter-[0-9]+-(?:en|hi)-[bfiam]-([0-9]+)-')) as skill,
      a.created_at, a.answers->(item->>'id')->>'correct' as correct
    from learning_private.practice_attempts a
    cross join lateral jsonb_array_elements(a.items) item
    left join learning_private.practice_bank b on b.id=item->>'id'
    where a.user_id=learner and a.created_at>=now()-interval '14 days'
  ), skill_state as (
    select distinct on (skill) skill,
      case when avg((correct='true')::integer)>=0.8 then 'true' else 'false' end as correct
    from observations where correct is not null
    group by skill,created_at order by skill,created_at desc
  ), scored as materialized (
    select c.*,coalesce(s.correct='false',false) as weak,
      (select count(*) from observations o where o.fingerprint=md5(lower(c.question->>'prompt'))) as seen,
      random() as tie
    from candidates c left join skill_state s using(skill)
  ), review as materialized (
    select * from scored where weak
    order by seen,abs(curriculum_day-learning_private.practice_day_limit(step_key)),tie
    limit greatest(0,needed/5)
  ), fresh as (
    select * from scored where id not in (select id from review)
    order by weak,seen,abs(curriculum_day-learning_private.practice_day_limit(step_key)),tie
    limit greatest(0,needed-(select count(*) from review))
  )
  select id,question,solution,curriculum_day from review
  union all select id,question,solution,curriculum_day from fresh;
$$;

-- Repair only unanswered, now-ineligible items when an old session resumes.
-- Answered items, scores, option order and progression are retained.
create or replace function learning_private.refresh_practice_items(
  learner uuid, step_key integer, assigned jsonb, answered jsonb)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare item jsonb; replacement record; output jsonb := '[]'::jsonb;
  lang text; pool jsonb;
begin
  select jsonb_agg(to_jsonb(c)) into pool from (
    select * from learning_private.practice_candidates(step_key,'en')
    union all select * from learning_private.practice_candidates(step_key,'hi')
  ) c;
  for item in select value from jsonb_array_elements(assigned) loop
    lang := item->>'language';
    if answered ? (item->>'id') or pool @> jsonb_build_array(jsonb_build_object('id',item->>'id')) then
      output := output || jsonb_build_array(item);
      continue;
    end if;
    select c->>'id' as id,c->'question' as question into replacement from jsonb_array_elements(pool) c
    where c->'question'->>'language'=lang and not exists(select 1 from jsonb_array_elements(assigned || output) used
      where used->>'id'=c->>'id' or lower(used->>'prompt')=lower(c->'question'->>'prompt'))
    order by (c->>'curriculum_day')::integer desc,random() limit 1;
    if replacement.id is null then raise exception 'Level-safe replacement bank is incomplete'; end if;
    item := learning_private.public_item(replacement.question) || jsonb_build_object('id',replacement.id);
    foreach lang in array array['options','left','right','tiles'] loop
      if item ? lang then
        item := jsonb_set(item,array[lang],(select jsonb_agg(value order by random())
          from jsonb_array_elements(item->lang) value));
      end if;
    end loop;
    output := output || jsonb_build_array(item);
  end loop;
  return output;
end;
$$;

create or replace function public.practice_overview()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; placement learning_private.placement_attempts; refreshed jsonb;
begin
  perform learning_private.require_learner(learner);
  select * into plan from public.learning_plans where user_id=learner;
  insert into learning_private.practice_progress(user_id,placed,current_step,study_timezone)
    values (learner,plan.start_level='Beginner',learning_private.step_for_level(plan.start_level),
      coalesce((select timezone from public.profiles where user_id=learner),'Asia/Kolkata'))
    on conflict (user_id) do nothing;
  select * into state from learning_private.practice_progress where user_id=learner;
  today := (now() at time zone state.study_timezone)::date;
  select * into placement from learning_private.placement_attempts where user_id=learner;
  select * into latest from learning_private.practice_attempts where user_id=learner and study_day=today
    order by attempt_number desc limit 1 for update;
  if latest.id is not null and latest.finished_at is null then
    refreshed := learning_private.refresh_practice_items(learner,latest.step_number,latest.items,latest.answers);
    if refreshed is distinct from latest.items then
      update learning_private.practice_attempts set items=refreshed where id=latest.id returning * into latest;
    end if;
  end if;
  return jsonb_build_object('placed',state.placed,'step',state.current_step,
    'level',learning_private.level_for_step(state.current_step),'today',today,
    'last_advanced',state.last_advanced,
    'placement',case when placement.user_id is null then null else jsonb_build_object(
      'items',(select coalesce(jsonb_agg(learning_private.public_item(item) order by ord),'[]'::jsonb)
        from jsonb_array_elements(placement.items) with ordinality x(item,ord)),
      'answers',placement.answers,'score',placement.score,'result_level',placement.result_level) end,
    'attempt',case when latest.id is null then null else jsonb_build_object(
      'id',latest.id,'step',latest.step_number,'items',latest.items,'answers',latest.answers,
      'score',latest.score,'passed',latest.passed,'finished',latest.finished_at is not null) end);
end;
$$;


create or replace function public.begin_practice()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; selected jsonb; count_en integer; count_hi integer;
  next_number integer;
begin
  perform learning_private.require_learner(learner);
  select * into plan from public.learning_plans where user_id=learner;
  perform public.practice_overview();
  select * into state from learning_private.practice_progress where user_id=learner for update;
  if not state.placed then raise exception 'Finish placement first'; end if;
  if state.current_step>150 then return public.practice_overview(); end if;
  today := (now() at time zone state.study_timezone)::date;
  if state.last_advanced>=today then return public.practice_overview(); end if;
  select * into latest from learning_private.practice_attempts where user_id=learner and study_day=today
    order by attempt_number desc limit 1;
  if latest.id is not null and latest.finished_at is null then return public.practice_overview(); end if;
  if latest.passed then return public.practice_overview(); end if;
  if latest.id is not null then
    count_en := (select count(*) from jsonb_array_elements(latest.items) x where x->>'language'='en');
    count_hi := latest.total-count_en;
  else
    count_en := case when plan.language='both' then plan.minutes/2 when plan.language='en' then plan.minutes else 0 end;
    count_hi := plan.minutes-count_en;
  end if;
  next_number := coalesce(latest.attempt_number,0)+1;
  with picked as (
    select * from learning_private.select_practice_items(learner,state.current_step,'en',count_en)
    union all
    select * from learning_private.select_practice_items(learner,state.current_step,'hi',count_hi)
  ), shuffled as (
    select learning_private.public_item(question) || jsonb_build_object('id',id,'options',
      case when question ? 'options' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'options') value)
        else '[]'::jsonb end,
      'left',case when question ? 'left' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'left') value)
        else '[]'::jsonb end,
      'right',case when question ? 'right' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'right') value)
        else '[]'::jsonb end,
      'tiles',case when question ? 'tiles' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'tiles') value)
        else '[]'::jsonb end) item from picked
  ) select jsonb_agg(item order by (item->>'curriculum_day')::integer,random()) into selected from shuffled;
  if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>count_en+count_hi then
    raise exception 'Level-safe practice bank is incomplete for this step'; end if;
  insert into learning_private.practice_attempts(user_id,study_day,step_number,attempt_number,items,total)
    values(learner,today,state.current_step,next_number,selected,count_en+count_hi);
  return public.practice_overview();
end;
$$;

create or replace function public.begin_placement()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  selected jsonb; needed integer; en_count integer; hi_count integer;
begin
  perform learning_private.require_learner(learner);
  select * into plan from public.learning_plans where user_id=learner;
  perform public.practice_overview();
  select * into state from learning_private.practice_progress where user_id=learner for update;
  if state.placed then raise exception 'Placement is already complete'; end if;
  if exists(select 1 from learning_private.placement_attempts where user_id=learner) then
    return public.practice_overview();
  end if;
  needed := learning_private.step_for_level(plan.start_level);
  en_count := case when plan.language='both' then 5 when plan.language='en' then 10 else 0 end;
  hi_count := 10-en_count;
  with picked as (
    select * from learning_private.select_practice_items(learner,needed,'en',en_count,true)
    union all
    select * from learning_private.select_practice_items(learner,needed,'hi',hi_count,true)
  ) select jsonb_agg(question || jsonb_build_object('id',id,'solution',solution,'options',
      (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'options') value))
    order by curriculum_day,random()) into selected from picked;
  if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>10 then
    raise exception 'Level-safe placement bank is incomplete'; end if;
  insert into learning_private.placement_attempts(user_id,selected_level,items) values(learner,plan.start_level,selected);
  return public.practice_overview();
end;
$$;

create or replace function public.get_weekly_quiz(default_timezone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  current_week date; edition learning_private.weekly_quizzes; selected jsonb; en_count integer; hi_count integer;
begin
  perform learning_private.require_learner(learner);
  perform public.practice_overview();
  select * into plan from public.learning_plans where user_id=learner;
  select * into state from learning_private.practice_progress where user_id=learner;
  if not state.placed then raise exception 'Finish placement first'; end if;
  current_week := date_trunc('week',now() at time zone state.study_timezone)::date;
  select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
  if edition.user_id is null or (edition.result is null and exists(
    select 1 from jsonb_array_elements(edition.questions) item
    where not exists(select 1 from learning_private.practice_candidates(least(150,state.current_step),item->>'kind') c
      where c.id=item->>'id'))) then
    en_count := case when plan.language='both' then 15 when plan.language='en' then 30 else 0 end;
    hi_count := 30-en_count;
    with picked as (
      select id,question,solution,'en'::text as language
      from learning_private.select_practice_items(learner,least(150,state.current_step),'en',en_count,true)
      union all
      select id,question,solution,'hi'::text as language
      from learning_private.select_practice_items(learner,least(150,state.current_step),'hi',hi_count,true)
    ), shuffled as (
      select p.id,p.question,p.solution,p.language,
        (select jsonb_agg(value order by md5(current_week::text || ':' || p.id || ':' || value))
          from jsonb_array_elements_text(p.question->'options') value) options from picked p
    ), numbered as (
      select s.*,(select position-1 from jsonb_array_elements_text(s.options) with ordinality o(value,position)
        where value=s.solution->>'value') answer from shuffled s
    ) select jsonb_agg(jsonb_build_object('id',id,'kind',language,'skill','practice',
      'topic',learning_private.level_for_step(state.current_step),'prompt',question->>'prompt',
      'options',options,'answer',answer,'explanation',question->>'explanation') order by id)
      into selected from numbered;
    if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>30 then raise exception 'Weekly practice bank is incomplete'; end if;
    insert into learning_private.weekly_quizzes(user_id,week_start,questions)
      values(learner,current_week,selected) on conflict (user_id,week_start) do update
      set questions=excluded.questions where learning_private.weekly_quizzes.result is null;
    select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
  end if;
  return jsonb_build_object('day',current_week,
    'questions',(select jsonb_agg(item-'answer'-'explanation' order by ord)
      from jsonb_array_elements(edition.questions) with ordinality x(item,ord)),
    'result',edition.result);
end;
$$;

create or replace function public.finish_practice_generation(day_key date, step_key integer, drafts jsonb, failure text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item jsonb; accepted integer := 0; correct_index integer; options jsonb; prompt text;
  existing learning_private.practice_generation_runs; stable_id text;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  select * into existing from learning_private.practice_generation_runs where run_day=day_key and step_number=step_key for update;
  if existing.run_day is null or existing.status<>'working' then raise exception 'No reserved generation run'; end if;
  if drafts is null then drafts := '[]'::jsonb; end if;
  if jsonb_typeof(drafts)<>'array' or jsonb_array_length(drafts)>5 then raise exception 'Invalid generation batch'; end if;
  for item in select value from jsonb_array_elements(drafts) value loop
    options := item->'options'; prompt := trim(item->>'prompt');
    if coalesce(item->>'policy_version','')<>'2'
      or coalesce(item->>'curriculum_day','') !~ '^[0-9]{1,2}$'
      or length(coalesce(item->>'skill',''))<3 then continue; end if;
    if (item->>'curriculum_day')::integer not between 1 and learning_private.practice_day_limit(step_key)
      then continue; end if;
    if item->>'language' not in ('en','hi') or item->>'type'<>'mcq' or prompt is null or length(prompt)<20
      or length(prompt)>500 or jsonb_typeof(options)<>'array' or jsonb_array_length(options)<>4
      or jsonb_typeof(item->'answer')<>'number' or length(coalesce(item->>'explanation',''))<25
      or length(coalesce(item->>'revision',''))<10 then continue; end if;
    correct_index := (item->>'answer')::integer;
    if correct_index not between 0 and 3 or
      (select count(distinct lower(trim(value))) from jsonb_array_elements_text(options) value)<>4 then continue; end if;
    stable_id := 'gemini-' || day_key || '-' || step_key || '-' || md5(lower(prompt));
    insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
      values(stable_id,step_key,item->>'language',
        jsonb_build_object('type','mcq','language',item->>'language','prompt',prompt,'options',options,
          'explanation',item->>'explanation','revision',item->>'revision','policy_version',2,
          'curriculum_day',(item->>'curriculum_day')::integer,'skill',item->>'skill','reviewed',step_key>10),
        jsonb_build_object('type','mcq','value',options->correct_index),'gemini')
      on conflict do nothing;
    if found then accepted := accepted+1; end if;
  end loop;
  update learning_private.practice_generation_runs set generated=least(5,generated+accepted),
    status=case when generated+accepted>=5 then 'done' when attempts>=4 then 'failed' else 'partial' end,
    last_error=left(failure,300) where run_day=day_key and step_number=step_key;
  return (select jsonb_build_object('generated',generated,'status',status,'attempts',attempts)
    from learning_private.practice_generation_runs where run_day=day_key and step_number=step_key);
end;
$$;

create or replace function public.admin_save_practice_question(step_key integer, lang_key text,
  question_data jsonb, answer_index integer, question_id text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare options jsonb := question_data->'options'; saved_id text;
begin
  if not exists(select 1 from learning_private.content_admins where user_id=auth.uid()) then
    raise exception 'Admin access required'; end if;
  if step_key not between 1 and 150 or lang_key not in ('en','hi') or question_data->>'type'<>'mcq'
    or length(trim(coalesce(question_data->>'prompt',''))) < 20
    or length(trim(coalesce(question_data->>'explanation',''))) < 25
    or length(trim(coalesce(question_data->>'revision',''))) < 10
    or jsonb_typeof(options)<>'array' or jsonb_array_length(options)<>4
    or answer_index not between 0 and 3 or
    (select count(distinct lower(trim(value))) from jsonb_array_elements_text(options) value)<>4
    then raise exception 'Invalid question'; end if;
  -- Existing deployed admin clients still author trusted manual questions.
  -- Supply safe metadata for that older payload shape during the rollout.
  if not (question_data ? 'curriculum_day') and not (question_data ? 'skill') then
    question_data := question_data || jsonb_build_object('curriculum_day',learning_private.practice_day_limit(step_key),
      'skill',lang_key || ':manual:' || step_key,'reviewed',true);
  end if;
  if coalesce(question_data->>'curriculum_day','') !~ '^[0-9]{1,2}$'
    or length(trim(coalesce(question_data->>'skill','')))<3
    or coalesce(question_data->>'reviewed','')<>'true' then raise exception 'Confirm the curriculum topic and level review'; end if;
  if (question_data->>'curriculum_day')::integer not between 1 and learning_private.practice_day_limit(step_key)
    then raise exception 'Topic is ahead of this step'; end if;
  saved_id := coalesce(question_id,'manual-' || gen_random_uuid());
  if question_id is not null and not exists(select 1 from learning_private.practice_bank
    where id=question_id and step_number=step_key and language=lang_key and source in ('manual','gemini'))
    then raise exception 'Only manual questions or AI drafts can be reviewed here'; end if;
  insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
    values(saved_id,step_key,lang_key,
      question_data || jsonb_build_object('language',lang_key,'policy_version',2),
      jsonb_build_object('type','mcq','value',options->answer_index),'manual')
    on conflict (id) do update set question=excluded.question,solution=excluded.solution,source=excluded.source;
  return saved_id;
end;
$$;


create or replace function public.admin_practice_coverage()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from learning_private.content_admins where user_id=auth.uid()) then
    raise exception 'Admin access required'; end if;
  return jsonb_build_object(
    'cells',(select coalesce(jsonb_agg(jsonb_build_object('step',s.step,'language',lang.code,
      'total',(select count(*) from learning_private.practice_candidates(s.step,lang.code))) order by s.step,lang.code),'[]'::jsonb)
      from generate_series(1,150) s(step) cross join (values ('en'),('hi')) lang(code)),
    'today',(select jsonb_build_object('done',count(*) filter(where status='done'),
      'generated',coalesce(sum(generated),0),'failed',count(*) filter(where status='failed'))
      from learning_private.practice_generation_runs where run_day=(now() at time zone 'Asia/Kolkata')::date));
end;
$$;


revoke all on function learning_private.refresh_practice_items(uuid,integer,jsonb,jsonb),
  learning_private.practice_day_limit(integer),
  learning_private.practice_candidates(integer,text),
  learning_private.select_practice_items(uuid,integer,text,integer,boolean) from public,anon,authenticated;
-- Existing authenticated RPC grants and ownership checks are preserved.
commit;
