import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = (await readFile(new URL('../supabase/functions/_shared/gemini-router.ts', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const state = new Map();
const calls = [];
let now = 1_800_000_000_000;
const realNow = Date.now;
Date.now = () => now;
const env = { GEMINI_QUESTION_API_KEY: 'questions', GEMINI_VOICE_API_KEY: 'voice', SUPABASE_URL: 'https://test.invalid', SUPABASE_SERVICE_ROLE_KEY: 'test' };
const Deno = { env: { get: key => env[key] } };
const createClient = () => ({ rpc: async (name, args) => {
  if (name === 'gemini_cooldown_state') return { data: state.get(args.role_key) || null, error: null };
  if (name === 'pause_gemini_key') { state.set(args.role_key, args.retry_time); return { error: null }; }
  throw new Error(name);
} });
let questionLimited = true;
const geminiFetch = async (_feature, _model, _url, init) => {
  const key = new Headers(init.headers).get('x-goog-api-key');
  calls.push(key);
  return questionLimited && key === 'questions' ? new Response('', { status: 429, headers: { 'Retry-After': '60' } }) : Response.json({ ok: true });
};
const exports = {};
new Function('Deno', 'createClient', 'geminiFetch', 'exports', code)(Deno, createClient, geminiFetch, exports);
try {
  assert.equal(exports.hasGeminiKey(), true);
  const invoke = (feature = 'practice-generator', model = 'gemini-test') =>
    exports.routedGeminiFetch(feature, model, 'https://test.invalid', { method: 'POST' });
  assert.equal((await invoke()).status, 429);
  assert.deepEqual(calls, ['questions']);
  assert.equal((await invoke()).status, 429);
  assert.deepEqual(calls, ['questions'], 'Cooldown must prevent a second provider request');
  now += 61_000;
  questionLimited = false;
  assert.equal((await invoke()).status, 200);
  assert.deepEqual(calls, ['questions', 'questions']);
  state.set('question', new Date(now + 60_000).toISOString());
  assert.equal((await invoke('application-writing', 'gemini-writing')).status, 200);
  assert.deepEqual(calls, ['questions', 'questions', 'questions'], 'Writing model has an independent cooldown');
  env.GEMINI_QUESTION_API_KEY = '';
  env.GEMINI_API_KEY = '';
  calls.length = 0;
  assert.equal(exports.hasGeminiKey(), false, 'Reserved voice key does not enable question work');
  assert.equal(exports.hasGeminiKey('current-affairs-daily'), true);
  assert.equal((await invoke()).status, 503);
  assert.deepEqual(calls, [], 'Reserved voice key must never be used');
  assert.equal((await invoke('current-affairs-daily')).status, 200);
  assert.deepEqual(calls, ['voice'], 'Current affairs must use the separate Gemini account');
  console.log('PASS question key routing, cooldown recovery and current affairs voice key routing.');
} finally { Date.now = realNow; }
