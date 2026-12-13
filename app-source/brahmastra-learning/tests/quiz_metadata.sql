do $$
declare visible jsonb;
begin
  visible := learning_private.public_questions('[{"id":"abc","kind":"en","prompt":"Choose a word.",
    "skill":"grammar","topic":"Introductions","options":["A","B"],"answer":1,
    "explanation":"Use the second option."}]'::jsonb)->0;
  if visible->>'skill' is distinct from 'grammar' or visible->>'topic' is distinct from 'Introductions' then
    raise exception 'Quiz review labels were stripped';
  end if;
  if visible ? 'answer' or visible ? 'explanation' then raise exception 'Quiz solutions were exposed'; end if;
end;
$$;
