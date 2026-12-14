import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

// Run the actual Edge handler with boundary mocks; no Gemini or Supabase calls.
const source = (await readFile(new URL('../supabase/functions/level-practice/index.ts', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
let handler;
let authenticated = true;
let reserved = { id: 'attempt', level: 'Foundation', lessons: [{ id: 'en-ask', prompt: 'Ask a question.' }] };
let rpcError = null;
let generations = 0;
let publications = 0;
let failedGeneration = false;
let count = 5;
const env = { APP_ORIGIN: 'https://app.example.test', SUPABASE_URL: 'https://supabase.example.test', SUPABASE_SERVICE_ROLE_KEY: 'fixture-service-key', GEMINI_API_KEY: 'fixture-gemini-key' };
const createClient = () => ({
  auth: { getUser: async () => ({ data: { user: authenticated ? { id: 'learner' } : null } }) },
  rpc: async (name, args) => {
    if (name === 'reserve_level_practice') return { data: reserved, error: rpcError };
    assert.equal(name, 'publish_level_practice');
    assert.equal(args.attempt_key, 'attempt');
    assert.equal(args.items.length, 5);
    assert.ok(args.items.every((item, index) => item.id === 'practice-' + index && item.skill === 'grammar'));
    publications++;
    // Simulate the database's answer-key stripping (also covered by SQL regression).
    return { data: args.items.map(({ answer, explanation, ...question }) => question), error: null };
  },
});
const geminiFetch = async () => {
  generations++;
  if (failedGeneration) return new Response('{}', { status: 429 });
  const questions = Array.from({ length: count }, (_, index) => ({ lessonId: 'en-ask', prompt: 'Apply the grammar pattern ' + index,
    options: ['Correct','Second','Third','Fourth'], answer: 0, explanation: 'This applies the taught pattern.' }));
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(questions) }] } }] });
};
new Function('createClient', 'assessmentThinking', 'geminiFetch', 'Deno', compiled)(createClient, () => ({}), geminiFetch,
  { env: { get: name => env[name] }, serve: value => { handler = value; } });
const request = (body = { track: 'en', skill: 'grammar' }, headers = {}) => new Request('https://supabase.example.test/functions/v1/level-practice', {
  method: 'POST', headers: { Authorization: 'Bearer fixture-token', 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
});
assert.equal((await handler(request(undefined, { Origin: 'https://untrusted.test' }))).status, 403);
assert.equal((await handler(new Request('https://supabase.example.test', { method: 'GET' }))).status, 405);
authenticated = false;
assert.equal((await handler(request())).status, 401);
authenticated = true;
assert.equal((await handler(request({ track: 'en', skill: 'invalid' }))).status, 400);
assert.equal(generations, 0);
rpcError = { message: 'Daily practice limit reached' };
assert.equal((await handler(request())).status, 409);
rpcError = null;
reserved = { id: 'attempt', ready: true, questions: [{ id: 'existing', options: ['a','b','c','d'] }] };
assert.equal((await (await handler(request())).json()).ready, true);
assert.equal(generations, 0);
reserved = { id: 'attempt', level: 'Foundation', lessons: [{ id: 'en-ask' }] };
let response = await handler(request());
assert.equal(response.status, 200);
let body = await response.json();
assert.equal(body.questions.length, 5);
assert.equal(body.questions[0].answer, undefined);
assert.equal(body.questions[0].explanation, undefined);
assert.equal(publications, 1);
failedGeneration = true;
assert.equal((await handler(request())).status, 503);
assert.equal(publications, 1, 'A generator failure must not publish or award proficiency');
failedGeneration = false;
count = 4;
assert.equal((await handler(request())).status, 503);
assert.equal(publications, 1, 'An incomplete generated batch must not publish');
console.log('PASS level-practice auth, origin, input, quota, reservation reuse, publication, private keys and generation failures');
