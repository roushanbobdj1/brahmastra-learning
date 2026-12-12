-- Upgrade an existing Brahmastra v0.2 database to weekly reviews.
begin;

create table learning_private.weekly_language_questions (
  id text primary key,
  kind text not null check (kind in ('en', 'hi')),
  data jsonb not null
);

create table learning_private.weekly_quizzes (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  questions jsonb not null,
  result jsonb,
  primary key (user_id, week_start)
);
alter table learning_private.weekly_language_questions enable row level security;
alter table learning_private.weekly_quizzes enable row level security;

create function public.get_weekly_quiz(default_timezone text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  learner uuid := auth.uid();
  zone text;
  chosen_track text;
  current_week date;
  assignment learning_private.weekly_quizzes;
  snapshot jsonb;
  options_only jsonb;
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  select p.timezone, p.track into zone, chosen_track from public.profiles p where p.user_id = learner;
  zone := coalesce(zone, default_timezone);
  chosen_track := coalesce(chosen_track, 'en');
  if not learning_private.valid_timezone(zone) then raise exception 'Invalid timezone'; end if;
  current_week := date_trunc('week', now() at time zone zone)::date;

  select * into assignment from learning_private.weekly_quizzes w
    where w.user_id = learner and w.week_start = current_week;
  if not found then
    with bank as (
      select q.id, 'review'::text as group_name, q.data from learning_private.weekly_language_questions q
        where q.kind = chosen_track
      union all
      select q.id, q.kind, q.data from learning_private.questions q
        where q.published and q.kind in (chosen_track, 'gk', 'skill')
    ), shuffled as (
      select *, row_number() over (partition by group_name order by md5(current_week::text || ':' || id), id) as position
      from bank
    )
    select jsonb_agg(data order by case group_name when 'review' then 0
      when chosen_track then 1 when 'gk' then 2 else 3 end, position) into snapshot
    from shuffled where position <= case group_name when 'review' then 4 when chosen_track then 2 else 1 end;
    if coalesce(jsonb_array_length(snapshot), 0) <> 8 then raise exception 'Weekly test content is not ready'; end if;

    insert into learning_private.weekly_quizzes(user_id, week_start, questions)
      values (learner, current_week, snapshot) on conflict (user_id, week_start) do nothing;
    select * into assignment from learning_private.weekly_quizzes w
      where w.user_id = learner and w.week_start = current_week;
  end if;

  select jsonb_agg(item - 'answer' - 'explanation' order by ordinal) into options_only
    from jsonb_array_elements(assignment.questions) with ordinality as q(item, ordinal);
  return jsonb_strip_nulls(jsonb_build_object('day', current_week, 'questions', options_only, 'result', assignment.result));
end
$$;

create function public.submit_weekly_quiz(quiz_week date, picks jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  learner uuid := auth.uid();
  assignment learning_private.weekly_quizzes;
  item jsonb;
  item_id text;
  selected integer;
  correct integer;
  points integer := 0;
  explanations jsonb := '{}'::jsonb;
  graded jsonb;
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  select * into assignment from learning_private.weekly_quizzes w
    where w.user_id = learner and w.week_start = quiz_week for update;
  if not found then raise exception 'Open the weekly test again'; end if;
  if assignment.result is not null then return assignment.result; end if;
  if jsonb_typeof(picks) is distinct from 'object' then raise exception 'Choose an answer for each question'; end if;

  for item in select jsonb_array_elements(assignment.questions) loop
    item_id := item ->> 'id';
    if (picks ->> item_id) is null or (picks ->> item_id) !~ '^[0-3]$' then
      raise exception 'Choose an answer for each question';
    end if;
    selected := (picks ->> item_id)::integer;
    correct := (item ->> 'answer')::integer;
    if selected = correct then points := points + 1; end if;
    explanations := explanations || jsonb_build_object(item_id, jsonb_build_object(
      'selected', selected, 'correct', correct, 'explanation', item -> 'explanation'));
  end loop;

  graded := jsonb_build_object('day', quiz_week, 'score', points,
    'total', jsonb_array_length(assignment.questions), 'answers', explanations);
  update learning_private.weekly_quizzes w set result = graded
    where w.user_id = learner and w.week_start = quiz_week;
  return graded;
end
$$;

revoke execute on function public.get_weekly_quiz(text), public.submit_weekly_quiz(date,jsonb)
  from public, anon, authenticated;
grant execute on function public.get_weekly_quiz(text), public.submit_weekly_quiz(date,jsonb)
  to authenticated;


insert into public.lessons(id,position,data) values
('en-clarify',16,'{"id":"en-clarify","track":"en","level":"Intermediate","title":"Clarify a plan","description":"Confirm who does what and by when.","minutes":8,"explanation":"Repeat the decision in your own words. Ask one specific question about a missing detail, then state your next action. Confirm dates and times explicitly.","examples":[["So I’ll share the outline by Tuesday.","Confirm the action and the date."],["Should I send it to the whole group or only to you?","Ask about the one detail still open."]],"prompt":"Write a reply confirming that you will prepare slides for a study group. Ask when the group wants the first draft.","model":"I’ll prepare the slides for Thursday’s session. Could you confirm when you want the first draft? I can share an outline on Tuesday.","speaking":{"prompt":"Imagine a classmate says, ‘Can you share the notes soon?’ Confirm what you can send and ask for a deadline.","seconds":[25,45],"checklist":["State what you will send.","Get a specific deadline.","Close with the next action."]}}'::jsonb),
('en-interview',17,'{"id":"en-interview","track":"en","level":"Intermediate","title":"Tell a story in an interview","description":"Show a skill through a specific example.","minutes":8,"explanation":"Use situation, task, action and result to organise an answer. Keep the background short, name what you did personally, and give a result you can support.","examples":[["Our group was missing two sources the day before submission.","Situation and task."],["I divided the search by topic and checked each source.","A specific personal action."],["We submitted the report on time with both sources.","A result you can verify."]],"prompt":"Answer ‘Tell me about a problem you helped solve’ in four sentences.","model":"Our group needed a venue for a practice session. I was responsible for finding a room. I checked three options and booked a free room near the library. Everyone could attend and we started on time.","speaking":{"prompt":"Tell a true story about solving a problem at school, home or work.","seconds":[35,60],"checklist":["Explain your responsibility.","Name the specific action you took.","End with an observable result."]}}'::jsonb),
('en-summarise',18,'{"id":"en-summarise","track":"en","level":"Intermediate","title":"Summarise a discussion","description":"Turn a conversation into a useful recap.","minutes":8,"explanation":"Put the main decision first. Include details only when they affect what happens next. Separate an agreed action from a question that is still open.","examples":[["We agreed to meet on Saturday.","The decision."],["Anya will bring the practice questions.","A named action."],["We still need to choose a place.","An open item."]],"prompt":"Summarise a discussion that chose a day for a workshop but left the time open.","model":"The workshop will take place on Saturday. Dev will share the materials by Friday. We still need to confirm the starting time.","speaking":{"prompt":"Summarise a group plan in three parts: a decision, an action and an open question.","seconds":[25,45],"checklist":["Lead with the main decision.","Give one action and its owner.","Flag what still needs deciding."]}}'::jsonb),
('en-arguments',19,'{"id":"en-arguments","track":"en","level":"Advanced","title":"Build an evidence-based argument","description":"Connect a claim to a reason and an example.","minutes":10,"explanation":"Make a claim you can defend, give evidence, and explain how that evidence supports your claim. A small example can illustrate a point without proving a general trend.","examples":[["The library should keep one study room open later during exams.","A specific claim."],["Last week, all five study tables were full at closing.","An observation; give its limits."],["A short trial would show whether the demand continues.","A proposal that matches the evidence."]],"prompt":"Propose one improvement for a study group. Include a reason, a specific example and one limitation.","model":"Our study group should reserve the first ten minutes for questions. In the last two meetings, several members waited until the end to mention confusing topics. Starting with questions could help us use the time better. We can try it for two meetings and check whether everyone has a chance to speak.","speaking":{"prompt":"Argue for an improvement using an example and explain what the example can show.","seconds":[40,65],"checklist":["Make one claim.","Connect a concrete example to the claim.","Mention a limit or next check."]}}'::jsonb),
('en-feedback',20,'{"id":"en-feedback","track":"en","level":"Advanced","title":"Give actionable feedback","description":"Discuss a problem respectfully and request a specific change.","minutes":10,"explanation":"Describe the behaviour you observed, explain its impact, and ask for a practical next step. Avoid assigning motives. Let the other person respond.","examples":[["Two figures on slide three are missing labels.","Describe what you observed."],["Readers cannot tell which month each figure represents.","Explain the impact."],["Could you add the month labels before we share it?","Request a specific, realistic action."]],"prompt":"Give feedback on notes that are accurate but hard to find, and request one improvement.","model":"The notes cover the right topics, but the files have similar names. It takes time to find a particular class. Could we put the date and topic in the filename from next week?","speaking":{"prompt":"Record constructive feedback about an unclear part of a group presentation.","seconds":[30,55],"checklist":["Describe the specific behaviour or example.","Explain its effect.","Ask for a practical change."]}}'::jsonb),
('en-briefing',21,'{"id":"en-briefing","track":"en","level":"Advanced","title":"Brief a team in one minute","description":"Lead with the update, the risk and the decision needed.","minutes":10,"explanation":"Start with the outcome or current status. Give the audience a decision or request at the end. Use only figures and details that change that decision.","examples":[["The first draft is complete and ready for review.","Lead with the status."],["One section still needs a reference.","Explain the relevant risk."],["Please tell me by 4 p.m. who can check it.","Ask for a decision and deadline."]],"prompt":"Write a briefing for a team that has finished its event plan but has not confirmed the room.","model":"The programme and speaker list are ready. The room remains unconfirmed, so we cannot send invitations yet. Can someone call the venue by 3 p.m.? If it is unavailable, we can book the smaller room.","speaking":{"prompt":"Give a one-minute team update with a decision needed before the end of today.","seconds":[40,75],"checklist":["Open with the current status.","Name what could delay the work.","State the decision needed and by when."]}}'::jsonb),
('en-counter',22,'{"id":"en-counter","track":"en","level":"Master","title":"Handle a strong counterargument","description":"Represent an opposing view fairly and answer its strongest point.","minutes":12,"explanation":"State the other side in terms its supporters would accept. Concede what their evidence shows, then explain where your recommendation differs and why.","examples":[["A longer trial would give us better data, and that matters.","Acknowledge the strongest point."],["A two-week pilot can catch practical problems before we commit to a full trial.","Offer a response that addresses the concern."]],"prompt":"Defend a short pilot against the argument that only a longer trial will provide enough information.","model":"A longer trial would produce more reliable evidence about participation. I agree that two weeks cannot settle that question. A short pilot can still reveal timing and access problems early. We should fix those issues first and run the longer trial if the pilot is feasible.","speaking":{"prompt":"Give a balanced response to a serious objection. Explain which part you accept and what you propose.","seconds":[50,85],"checklist":["Summarise the objection fairly.","Concede a defensible point.","Give a reasoned response and next step."]}}'::jsonb),
('en-negotiate',23,'{"id":"en-negotiate","track":"en","level":"Master","title":"Negotiate a trade-off","description":"Use shared priorities and a conditional proposal.","minutes":12,"explanation":"Ask why each position matters. Identify a common priority before offering options. A useful conditional proposal states what each side does and how agreement will be checked.","examples":[["Is the deadline fixed because the invitations go out on Friday?","Learn what is driving the position."],["If we approve the outline today, I can deliver the final copy on Thursday.","Offer a conditional exchange."],["Shall we confirm the outline by 5 p.m.?","Confirm the agreement."]],"prompt":"Write a proposal for two teammates who need the same study room at the same time.","model":"We both need a quiet space. If your group needs the projector, you can use the room for the first hour. My group can use the library then and move in for the second hour. Can we confirm the change with both groups this evening?","speaking":{"prompt":"Negotiate a realistic compromise about a deadline or shared resource.","seconds":[50,85],"checklist":["Name a shared priority.","Offer an explicit trade-off.","Confirm who does what and when."]}}'::jsonb),
('en-audience',24,'{"id":"en-audience","track":"en","level":"Master","title":"Adapt your message for two audiences","description":"Keep the facts consistent while changing tone and detail.","minutes":12,"explanation":"Identify what each audience already knows and what they need to do. Choose a suitable level of detail and explain technical terms where needed. Keep dates, decisions and uncertainty consistent.","examples":[["The build passed checks, but the release is delayed while we review login.","An internal team update."],["The app update will arrive later. We are checking that everyone can sign in.","A reader-friendly update with the same facts."]],"prompt":"Explain a changed workshop time in one message to the organisers and in a second message to attendees.","model":"Organisers: The hall opens at 11, so move registration to 11:15 and update the schedule today. Attendees: Registration now starts at 11:15 because the hall opens later. Please arrive after 11.","speaking":{"prompt":"Record two short versions of the same announcement, one for a team and one for the public.","seconds":[55,90],"checklist":["Keep the facts consistent.","Explain unfamiliar terms in the public version.","Make the audience’s next action clear."]}}'::jsonb),
('hi-yojana',25,'{"id":"hi-yojana","track":"hi","level":"Intermediate","title":"योजना की पुष्टि कीजिए","description":"Confirm a plan and ask one precise question.","minutes":8,"explanation":"अपनी समझ के अनुसार तय काम दोहराइए। फिर जो बात अस्पष्ट है, उसके बारे में एक स्पष्ट प्रश्न पूछिए। अंत में अगला कदम बताइए।","examples":[["मैं गुरुवार तक रूपरेखा भेज दूँगी।","Confirm the action and deadline."],["क्या इसे पूरे समूह को भेजना है?","Ask about one missing detail."]],"prompt":"एक संदेश लिखिए जिसमें आप नोट्स भेजने की पुष्टि करें और समय पूछें।","model":"मैं बैठक के नोट्स तैयार कर दूँगा। कृपया बताइए कि आपको वे किस समय तक चाहिए। समय तय होने पर मैं उन्हें समूह में भेज दूँगा।","speaking":{"prompt":"किसी मित्र के साथ पढ़ाई का समय तय कीजिए और एक अस्पष्ट बात पूछिए।","seconds":[25,45],"checklist":["तय काम को अपने शब्दों में कहिए।","अनिश्चित बात पर एक प्रश्न पूछिए।","अगला कदम बताइए।"]}}'::jsonb),
('hi-sakshatkar',26,'{"id":"hi-sakshatkar","track":"hi","level":"Intermediate","title":"साक्षात्कार में अपना अनुभव बताइए","description":"Describe a real experience in a useful order.","minutes":8,"explanation":"पहले स्थिति और अपनी ज़िम्मेदारी बताइए। फिर उस काम का वर्णन कीजिए जो आपने स्वयं किया। अंत में ऐसा परिणाम बताइए जिसे आप समझा सकें।","examples":[["समूह को एक दिन में दो स्रोत ढूँढ़ने थे।","Situation and task."],["मैंने विषय बाँटे और दोनों स्रोत जाँचे।","Specific action."],["रिपोर्ट समय पर जमा हुई।","Result."]],"prompt":"उस समय के बारे में चार वाक्य लिखिए जब आपने कोई समस्या हल करने में मदद की।","model":"हमारे समूह को अभ्यास के लिए एक कमरा चाहिए था। जगह ढूँढ़ने की ज़िम्मेदारी मेरी थी। मैंने तीन विकल्प जाँचे और पुस्तकालय के पास एक कमरा तय किया। सभी समय पर पहुँचे और अभ्यास पूरा हुआ।","speaking":{"prompt":"घर, स्कूल या काम की किसी वास्तविक समस्या का अनुभव सुनाइए।","seconds":[35,60],"checklist":["अपनी ज़िम्मेदारी बताइए।","वह कदम बताइए जो आपने स्वयं उठाया।","परिणाम स्पष्ट कीजिए।"]}}'::jsonb),
('hi-saar',27,'{"id":"hi-saar","track":"hi","level":"Intermediate","title":"बातचीत का सार लिखिए","description":"Summarise decisions, actions and open questions.","minutes":8,"explanation":"मुख्य निर्णय से शुरुआत कीजिए। केवल वही विवरण जोड़िए जो आगे की कार्रवाई पर असर डालता है। जो बात तय नहीं हुई है, उसे अलग पहचानिए।","examples":[["हम शनिवार को मिलेंगे।","Decision."],["रिया शुक्रवार तक सामग्री भेजेगी।","Action and owner."],["स्थान अभी तय करना है।","Open question."]],"prompt":"कार्यशाला का दिन तय है, पर समय तय नहीं है। बातचीत का सार लिखिए।","model":"कार्यशाला शनिवार को होगी। रिया शुक्रवार तक अभ्यास सामग्री भेजेगी। आरंभ का समय अगली बातचीत में तय होगा।","speaking":{"prompt":"किसी समूह चर्चा का एक निर्णय, एक काम और एक खुला प्रश्न बताइए।","seconds":[25,45],"checklist":["मुख्य निर्णय से शुरू कीजिए।","काम और ज़िम्मेदार व्यक्ति बताइए।","बाकी प्रश्न अलग बताइए।"]}}'::jsonb),
('hi-tark',28,'{"id":"hi-tark","track":"hi","level":"Advanced","title":"उदाहरण के साथ तर्क रखिए","description":"Support a point with evidence and explain its limits.","minutes":10,"explanation":"पहले अपना दावा स्पष्ट कीजिए। फिर ऐसा उदाहरण या प्रमाण दीजिए जिसका दावे से संबंध हो। एक उदाहरण की सीमा बताने से तर्क अधिक विश्वसनीय होता है।","examples":[["परीक्षा के दिनों में एक अध्ययन कक्ष देर तक खुलना चाहिए।","Claim."],["पिछले सप्ताह बंद होने के समय सभी मेज़ें भरी थीं।","Observation."],["एक सप्ताह का परीक्षण वास्तविक माँग समझने में मदद करेगा।","Next check."]],"prompt":"अपने अध्ययन समूह के लिए एक सुधार सुझाइए। कारण, उदाहरण और सीमा बताइए।","model":"हमें शुरुआती दस मिनट प्रश्नों के लिए रखने चाहिए। पिछली दो बैठकों में कई प्रश्न अंत में आए थे। शुरुआत में प्रश्न लेने से समय का बेहतर उपयोग हो सकता है। दो बैठकों में इसे आज़माकर परिणाम देखेंगे।","speaking":{"prompt":"किसी सुधार के पक्ष में तर्क दीजिए और बताइए कि आपके उदाहरण की सीमा क्या है।","seconds":[40,65],"checklist":["एक स्पष्ट दावा कीजिए।","उदाहरण को दावे से जोड़िए।","सीमा या आगे की जाँच बताइए।"]}}'::jsonb),
('hi-pratikriya',29,'{"id":"hi-pratikriya","track":"hi","level":"Advanced","title":"सुधार की उपयोगी प्रतिक्रिया दीजिए","description":"Describe a specific issue and suggest a respectful next step.","minutes":10,"explanation":"जो देखा, उसी का वर्णन कीजिए। उसका प्रभाव बताइए और एक ठोस बदलाव सुझाइए। व्यक्ति की मंशा के बारे में अनुमान लगाने की आवश्यकता नहीं है।","examples":[["तीसरी स्लाइड में दो संख्याओं के साथ महीने नहीं लिखे हैं।","Observation."],["पाठक दोनों संख्याओं की तुलना नहीं कर पाएँगे।","Impact."],["क्या साझा करने से पहले महीने जोड़ सकते हैं?","A concrete request."]],"prompt":"नोट्स सही हैं, लेकिन उन्हें ढूँढ़ना कठिन है। एक विनम्र प्रतिक्रिया लिखिए।","model":"नोट्स में ज़रूरी विषय शामिल हैं। फ़ाइलों के नाम एक जैसे हैं, इसलिए सही कक्षा के नोट्स ढूँढ़ने में समय लगता है। क्या अगली बार नाम में तारीख और विषय जोड़ सकते हैं?","speaking":{"prompt":"किसी प्रस्तुति के एक अस्पष्ट हिस्से पर उपयोगी प्रतिक्रिया रिकॉर्ड कीजिए।","seconds":[30,55],"checklist":["एक स्पष्ट उदाहरण दीजिए।","उसका प्रभाव समझाइए।","ऐसा बदलाव सुझाइए जिसे किया जा सके।"]}}'::jsonb),
('hi-suchna',30,'{"id":"hi-suchna","track":"hi","level":"Advanced","title":"एक मिनट में स्थिति बताइए","description":"Brief a group on status, risks and decisions.","minutes":10,"explanation":"पहले वर्तमान स्थिति बताइए। फिर वह बाधा चुनिए जो निर्णय पर असर डालती है। अंत में स्पष्ट समय के साथ बताइए कि समूह से क्या चाहिए।","examples":[["पहला मसौदा जाँच के लिए तैयार है।","Status."],["एक अनुच्छेद का स्रोत बाकी है।","Risk."],["कृपया शाम चार बजे तक बताइए कि इसे कौन जाँचेगा।","Decision and deadline."]],"prompt":"कार्यक्रम तैयार है, लेकिन कमरा तय नहीं है। समूह के लिए संक्षिप्त सूचना लिखिए।","model":"कार्यक्रम और वक्ताओं की सूची तैयार हैं। कमरा तय नहीं हुआ है, इसलिए निमंत्रण अभी रोकें। कृपया तीन बजे तक स्थल से पुष्टि करें। जगह न मिले तो छोटा कक्ष ले सकते हैं।","speaking":{"prompt":"किसी समूह के लिए एक मिनट की स्थिति सूचना दीजिए और एक निर्णय माँगिए।","seconds":[40,75],"checklist":["वर्तमान स्थिति से शुरू कीजिए।","एक वास्तविक बाधा बताइए।","निर्णय और समय सीमा स्पष्ट कीजिए।"]}}'::jsonb),
('hi-prativad',31,'{"id":"hi-prativad","track":"hi","level":"Master","title":"मज़बूत आपत्ति का उत्तर दीजिए","description":"Represent the other side fairly before responding.","minutes":12,"explanation":"दूसरे पक्ष की सबसे मजबूत आपत्ति को निष्पक्ष ढंग से रखिए। उसका सही हिस्सा स्वीकार कीजिए। फिर बताइए कि आपकी सिफारिश किन कारणों से अलग है।","examples":[["लंबे परीक्षण से बेहतर आँकड़े मिल सकते हैं। यह चिंता सही है।","A fair concession."],["छोटा परीक्षण पहले समय और व्यवस्था की समस्याएँ दिखा सकता है।","A response to the concern."]],"prompt":"लंबे परीक्षण की माँग करने वाले व्यक्ति को छोटे परीक्षण का उद्देश्य समझाइए।","model":"लंबे परीक्षण से भागीदारी के बारे में भरोसेमंद जानकारी मिलेगी। दो सप्ताह में यह तय नहीं होगा। फिर भी छोटा परीक्षण समय और पहुँच की समस्याएँ जल्दी दिखा सकता है। उन्हें ठीक करने के बाद लंबा परीक्षण करना उचित होगा।","speaking":{"prompt":"एक मज़बूत आपत्ति का निष्पक्ष उत्तर दीजिए और आगे का रास्ता सुझाइए।","seconds":[50,85],"checklist":["दूसरे पक्ष की मुख्य बात ठीक से बताइए।","एक उचित बिंदु स्वीकार कीजिए।","कारण और अगला कदम दीजिए।"]}}'::jsonb),
('hi-samjhauta',32,'{"id":"hi-samjhauta","track":"hi","level":"Master","title":"साझा प्राथमिकता से समझौता कीजिए","description":"Find an agreement by making conditions explicit.","minutes":12,"explanation":"हर पक्ष की माँग के पीछे का कारण पूछिए। साझा प्राथमिकता तय कीजिए, फिर दोनों के लिए स्पष्ट शर्तों वाला प्रस्ताव रखिए। सहमति के बाद ज़िम्मेदारी और समय दोहराइए।","examples":[["क्या शुक्रवार की समय सीमा निमंत्रण भेजने के कारण तय है?","Identify the reason."],["यदि आज रूपरेखा तय हो जाए, तो अंतिम प्रति गुरुवार को मिल सकती है।","Conditional proposal."]],"prompt":"दो समूह एक ही समय पर अध्ययन कक्ष चाहते हैं। समाधान का प्रस्ताव लिखिए।","model":"दोनों समूहों को शांत जगह चाहिए। यदि आपके समूह को प्रोजेक्टर चाहिए, तो पहला घंटा आप कक्ष में रहें। मेरा समूह तब पुस्तकालय में रहेगा और अगले घंटे कक्ष का उपयोग करेगा। क्या आज शाम दोनों समूह इसकी पुष्टि कर सकते हैं?","speaking":{"prompt":"समय या किसी साझा साधन को लेकर एक समझौता बोलकर सुझाइए।","seconds":[50,85],"checklist":["एक साझा प्राथमिकता बताइए।","दोनों तरफ की शर्तें स्पष्ट कीजिए।","सहमति की पुष्टि का तरीका बताइए।"]}}'::jsonb),
('hi-shrota',33,'{"id":"hi-shrota","track":"hi","level":"Master","title":"श्रोता के अनुसार संदेश बदलिए","description":"Keep the facts while changing the wording and detail.","minutes":12,"explanation":"पहचानिए कि हर श्रोता पहले से क्या जानता है और उसे अब क्या करना है। उसी अनुसार शब्द और विवरण चुनिए। तथ्य, तारीख और अनिश्चितता दोनों संदेशों में एक जैसे रखिए।","examples":[["जाँच पूरी है, लेकिन लॉगिन की समीक्षा के कारण रिलीज़ देर से होगी।","Message for the project team."],["ऐप अपडेट थोड़ी देर से आएगा। हम देख रहे हैं कि सभी लोग साइन इन कर सकें।","Message for learners."]],"prompt":"कार्यशाला का समय बदल गया है। आयोजकों और प्रतिभागियों के लिए अलग संदेश लिखिए।","model":"आयोजकों के लिए: सभागार 11 बजे खुलेगा। पंजीकरण 11:15 पर रखें और आज कार्यक्रम सूची बदलें। प्रतिभागियों के लिए: पंजीकरण अब 11:15 बजे शुरू होगा। कृपया 11 बजे के बाद आएँ।","speaking":{"prompt":"एक सूचना को दो रूपों में बोलिए, पहला अपनी टीम के लिए और दूसरा आम श्रोताओं के लिए।","seconds":[55,90],"checklist":["दोनों रूपों में तथ्य एक जैसे रखें।","आम श्रोताओं के लिए कठिन शब्द समझाइए।","हर श्रोता का अगला कदम स्पष्ट करें।"]}}'::jsonb)
on conflict (id) do update set position=excluded.position,data=excluded.data;
insert into learning_private.weekly_language_questions(id,kind,data) values
('review-en-01','en','{"id":"review-en-01","kind":"en","prompt":"What is the clearest way to confirm an unclear deadline?","options":["I will try to send it soon.","Could you confirm the date and time you need it?","You can tell me later.","I know when you need it."],"answer":1,"explanation":"An exact date and time reduce ambiguity."}'::jsonb),
('review-en-02','en','{"id":"review-en-02","kind":"en","prompt":"In a story about solving a problem, which sentence names a personal action?","options":["The group was worried.","The deadline was Monday.","I checked each source against the original report.","We were happy at the end."],"answer":2,"explanation":"The action describes what the speaker personally did."}'::jsonb),
('review-en-03','en','{"id":"review-en-03","kind":"en","prompt":"Which sentence correctly marks an undecided detail?","options":["We agreed to meet on Saturday.","Maya will send the notes.","We still need to confirm the time.","The workshop starts at 10."],"answer":2,"explanation":"It separates an open question from decisions."}'::jsonb),
('review-en-04','en','{"id":"review-en-04","kind":"en","prompt":"Which response matches the strength of limited evidence?","options":["One crowded evening proves we always need more space.","The data are useless because they are small.","One crowded evening suggests a short trial could be useful.","Everyone already agrees with the plan."],"answer":2,"explanation":"It draws a limited conclusion and proposes a way to gather more evidence."}'::jsonb),
('review-en-05','en','{"id":"review-en-05","kind":"en","prompt":"Which feedback is easiest to act on?","options":["Your slides are bad.","You didn’t try hard enough.","Everybody was confused.","Could you label the two numbers on slide three with their months?"],"answer":3,"explanation":"It identifies the exact change the recipient can make."}'::jsonb),
('review-en-06','en','{"id":"review-en-06","kind":"en","prompt":"What should a short team briefing end with?","options":["A new unrelated topic.","A clear request or decision with a time if needed.","A repeat of every detail.","A long apology."],"answer":1,"explanation":"The team needs to know what happens next."}'::jsonb),
('review-en-07','en','{"id":"review-en-07","kind":"en","prompt":"What is a fair way to respond to an objection?","options":["Restate its strongest point and explain what you accept.","Make the objection sound weaker.","Ignore any part you agree with.","Question the speaker’s motives."],"answer":0,"explanation":"A fair restatement and explicit concession make the reply more useful."}'::jsonb),
('review-en-08','en','{"id":"review-en-08","kind":"en","prompt":"Which is a conditional trade-off?","options":["We will see what happens.","Everyone gets exactly what they want.","If we agree on the outline today, I can finish the copy by Thursday.","You must accept my deadline."],"answer":2,"explanation":"The proposal connects a contribution with a clear condition."}'::jsonb),
('review-en-09','en','{"id":"review-en-09","kind":"en","prompt":"When adapting a message from a project team to the public, what stays consistent?","options":["The technical vocabulary.","The length.","The facts and dates.","The greeting."],"answer":2,"explanation":"Tone and detail can change while the facts stay the same."}'::jsonb),
('review-hi-01','hi','{"id":"review-hi-01","kind":"hi","prompt":"समय सीमा स्पष्ट करने के लिए कौन-सा प्रश्न उपयोगी है?","options":["मैं कभी भी भेज दूँगा।","कृपया तारीख और समय की पुष्टि करें।","बाद में देखेंगे।","इसकी ज़रूरत नहीं है।"],"answer":1,"explanation":"तारीख और समय पूछने से अस्पष्टता कम होती है।"}'::jsonb),
('review-hi-02','hi','{"id":"review-hi-02","kind":"hi","prompt":"अनुभव बताते समय कौन-सा वाक्य अपना काम दिखाता है?","options":["समूह परेशान था।","समय कम था।","मैंने दोनों स्रोतों की मूल रिपोर्ट से तुलना की।","सबको परिणाम अच्छा लगा।"],"answer":2,"explanation":"इसमें वक्ता के अपने कदम का वर्णन है।"}'::jsonb),
('review-hi-03','hi','{"id":"review-hi-03","kind":"hi","prompt":"कौन-सा वाक्य अभी बाकी निर्णय बताता है?","options":["हमने शनिवार चुना है।","रिया नोट्स भेजेगी।","स्थान अभी तय करना है।","कक्षा दस बजे शुरू होगी।"],"answer":2,"explanation":"यह तय और अनिर्णीत बातों को अलग रखता है।"}'::jsonb),
('review-hi-04','hi','{"id":"review-hi-04","kind":"hi","prompt":"कम प्रमाण के साथ कौन-सा निष्कर्ष उचित है?","options":["एक उदाहरण से हर स्थिति सिद्ध हो गई।","इस अवलोकन के आधार पर छोटा परीक्षण उपयोगी हो सकता है।","अब और जाँच की ज़रूरत नहीं है।","सबको सहमत होना ही होगा।"],"answer":1,"explanation":"निष्कर्ष उपलब्ध प्रमाण की सीमा में रहता है।"}'::jsonb),
('review-hi-05','hi','{"id":"review-hi-05","kind":"hi","prompt":"कौन-सी प्रतिक्रिया सुधार करने में सबसे उपयोगी है?","options":["आपने ध्यान नहीं दिया।","सब गलत है।","तीसरी स्लाइड पर दोनों संख्याओं के महीने जोड़िए।","आप हमेशा ऐसा करते हैं।"],"answer":2,"explanation":"बदलाव स्पष्ट है और अगले कदम के रूप में किया जा सकता है।"}'::jsonb),
('review-hi-06','hi','{"id":"review-hi-06","kind":"hi","prompt":"संक्षिप्त स्थिति सूचना के अंत में क्या होना चाहिए?","options":["नई असंबंधित बात।","सभी पुराने विवरण।","स्पष्ट निर्णय या अनुरोध और उसकी समय सीमा।","केवल अभिवादन।"],"answer":2,"explanation":"समूह को पता होना चाहिए कि अब क्या करना है।"}'::jsonb),
('review-hi-07','hi','{"id":"review-hi-07","kind":"hi","prompt":"आपत्ति का निष्पक्ष उत्तर कैसे शुरू करें?","options":["आपत्ति को कमज़ोर रूप में दोहराएँ।","उसके सबसे मजबूत बिंदु को ठीक से बताएँ।","वक्ता की मंशा पर सवाल करें।","सहमत बिंदु छिपाएँ।"],"answer":1,"explanation":"सही ढंग से आपत्ति रखना उपयोगी बातचीत की शुरुआत है।"}'::jsonb),
('review-hi-08','hi','{"id":"review-hi-08","kind":"hi","prompt":"किस वाक्य में स्पष्ट शर्त वाला प्रस्ताव है?","options":["यदि आज रूपरेखा तय हो जाए, तो गुरुवार को अंतिम प्रति दूँगी।","हम फिर देखेंगे।","मेरा तरीका ही चलेगा।","किसी को कुछ करने की ज़रूरत नहीं है।"],"answer":0,"explanation":"प्रस्ताव एक काम को स्पष्ट शर्त और समय से जोड़ता है।"}'::jsonb),
('review-hi-09','hi','{"id":"review-hi-09","kind":"hi","prompt":"श्रोता बदलने पर क्या समान रहना चाहिए?","options":["सभी तकनीकी शब्द।","वाक्यों की कुल संख्या।","मुख्य तथ्य और तारीखें।","संबोधन।"],"answer":2,"explanation":"अभिव्यक्ति बदल सकती है, लेकिन जानकारी सही और समान रहनी चाहिए।"}'::jsonb)
on conflict (id) do update set kind=excluded.kind,data=excluded.data;
commit;

select (select count(*) from public.lessons where published) as published_lessons,
       (select count(*) from learning_private.weekly_language_questions) as review_questions;
