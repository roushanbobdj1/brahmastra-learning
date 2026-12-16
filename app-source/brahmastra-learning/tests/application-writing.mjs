import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import ts from 'typescript';
import * as course from '../supabase/functions/_shared/application-course.ts';

assert.equal(course.applicationCount, 50);
for (const language of ['en', 'hi']) {
  const catalog = Array.from({ length: 50 }, (_, index) => course.applicationLesson(index + 1, language));
  assert.equal(new Set(catalog.map(lesson => lesson.title)).size, 50);
  assert.equal(new Set(catalog.map(lesson => lesson.scenario)).size, 50);
  assert.ok(catalog.every(lesson => lesson.recipient && lesson.guidance && lesson.body));
}

const learner = '5e6785eb-8dde-49f4-a8a4-3f9adb636772';
const otherLearner = 'be5f1be5-c116-4b8e-a3ee-27c424a2ec2a';
const db = new PGlite();
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
    insert into auth.users values ('${learner}'), ('${otherLearner}');
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261215040000_application_writing.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261216191000_application_writing_attempt_reservation.sql', import.meta.url), 'utf8'));

  const source = await readFile(new URL('../supabase/functions/application-writing/index.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
    .replace(/^import [\s\S]*?;\n/gm, '');
  let handler;
  let appOrigin = 'https://app.test';
  const Deno = {
    env: { get: key => ({ APP_ORIGIN: appOrigin, SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service' })[key] },
    serve: callback => { handler = callback; },
  };
  const createClient = () => ({
    auth: { getUser: async token => ({ data: { user: token === 'valid' ? { id: learner } : null } }) },
    async rpc(name, { learner_id, writing_language }) {
      assert.equal(name, 'reserve_application_writing_attempt');
      const { rows } = await db.query('select public.reserve_application_writing_attempt($1, $2) as reserved',
        [learner_id, writing_language]);
      return { data: rows[0].reserved };
    },
    from: table => {
      assert.equal(table, 'application_writing_progress');
      const params = [];
      const conditions = [];
      let operation = 'select';
      let changes;
      const query = {
        async upsert(row) {
          await db.query('insert into public.application_writing_progress (user_id, language) values ($1, $2) on conflict do nothing',
            [row.user_id, row.language]);
          return {};
        },
        update(values) { operation = 'update'; changes = values; return query; },
        select(columns) { assert.equal(columns, 'passed_levels'); return query; },
        eq(column, value) { conditions.push(`${column} = $${params.push(value)}`); return query; },
        async then(resolve, reject) {
          try {
            const where = conditions.join(' and ');
            const result = operation === 'select'
              ? await db.query(`select passed_levels from public.application_writing_progress where ${where}`, params)
              : await db.query(`update public.application_writing_progress set ${Object.keys(changes)[0]} = $${params.length + 1}
                  where ${where} returning passed_levels`, [...params, Object.values(changes)[0]]);
            return resolve({ data: result.rows[0] ?? null });
          } catch (error) { return reject(error); }
        },
        single() { return query; },
      };
      return query;
    },
  });
  let calls = 0;
  let content = 29;
  let upstreamStatus = 200;
  const gemini = (_feature, _model, _url, init) => {
    calls++;
    const prompt = JSON.parse(init.body);
    assert.match(prompt.systemInstruction.parts[0].text, /untrusted answer text/);
    if (upstreamStatus !== 200) return new Response(null, { status: upstreamStatus });
    const marks = { format: 25, content, language: 23, tone: 12 };
    const feedback = Object.fromEntries(course.rubricKeys.map(key => [key, 'Feedback']));
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ marks, feedback }) }] } }] });
  };
  new Function('Deno', 'createClient', 'routedGeminiFetch', 'hasGeminiKey', 'assessmentThinking', ...Object.keys(course), code)(
    Deno, createClient, gemini, () => true, () => ({}), ...Object.values(course),
  );
  const submit = (language, level, token = 'valid') => handler(new Request('https://app.test/application-writing', {
    method: 'POST', headers: { Origin: 'https://app.test', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ language, level, draft: 'An independently written application' }),
  }));
  const resetCooldown = language => db.query('update public.application_writing_progress set last_attempt_at = null where language = $1', [language]);

  appOrigin = 'https://roushanbobdj1.github.io';
  const preflight = origin => handler(new Request('https://app.test/application-writing', {
    method: 'OPTIONS', headers: { Origin: origin },
  }));
  for (const origin of [appOrigin, 'https://webbuildix.online']) {
    const response = await preflight(origin);
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
  }
  assert.equal((await preflight('https://other.test')).status, 403);
  appOrigin = 'https://app.test';
  assert.equal((await preflight('https://webbuildix.online')).status, 403);

  assert.equal((await submit('en', 1, 'invalid')).status, 401);
  assert.equal((await submit('en', 2)).status, 409);
  assert.equal(calls, 0);

  const below = await (await submit('en', 1)).json();
  assert.equal(below.score, 89);
  assert.equal(below.passedLevels, 0);
  assert.equal((await submit('en', 1)).status, 429);

  await resetCooldown('en');
  content = 36;
  assert.equal((await submit('en', 1)).status, 503, 'Invalid rubric output cannot unlock a level');

  await resetCooldown('en');
  content = 30;
  upstreamStatus = 503;
  const unavailable = await submit('en', 1);
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get('retry-after'), '60');
  assert.deepEqual(await unavailable.json(), { error: 'retry' });
  assert.equal((await db.query("select passed_levels from public.application_writing_progress where language='en'")).rows[0].passed_levels, 0);

  await resetCooldown('en');
  upstreamStatus = 200;
  const pass = await (await submit('en', 1)).json();
  assert.equal(pass.score, 90);
  assert.equal(pass.passedLevels, 1);
  assert.equal((await submit('hi', 2)).status, 409);

  await db.query("insert into public.application_writing_progress values ($1, 'en', 2, null)", [otherLearner]);
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${learner}';`);
  const rows = await db.query('select user_id, language, passed_levels from public.application_writing_progress order by language');
  assert.deepEqual(rows.rows, [
    { user_id: learner, language: 'en', passed_levels: 1 },
    { user_id: learner, language: 'hi', passed_levels: 0 },
  ]);
  await assert.rejects(db.query('update public.application_writing_progress set passed_levels = 50'), /permission denied/);
  await assert.rejects(db.query("select public.reserve_application_writing_attempt(auth.uid(), 'en')"), /permission denied/);
  console.log('PASS application writing: two catalogs, authenticated grading, lock, retry, 90% pass, separate progress and row-level access.');
} finally {
  await db.close();
}
