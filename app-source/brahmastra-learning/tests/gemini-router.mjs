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
  const invoke = role => exports.routedGeminiFetch('practice-generator', 'gemini-test', 'https://test.invalid', { method: 'POST', headers: { 'Content-Type': 'application/json' } }, role);
  assert.equal((await invoke('question')).status, 200);
  assert.deepEqual(calls, ['questions', 'voice']);
  assert.equal((await invoke('question')).status, 200);
  assert.deepEqual(calls, ['questions', 'voice', 'voice']);
  now += 61_000;
  questionLimited = false;
  assert.equal((await invoke('question')).status, 200);
  assert.equal(calls.at(-1), 'questions', 'Primary returns after the cooldown');
  assert.equal((await invoke('voice')).status, 200);
  assert.equal(calls.at(-1), 'voice', 'Voice prefers its own account');
  env.GEMINI_VOICE_API_KEY = 'questions';
  questionLimited = true;
  state.clear(); calls.length = 0;
  assert.equal((await invoke('voice')).status, 429);
  assert.deepEqual(calls, ['questions'], 'The same project key is never retried twice');
  env.GEMINI_VOICE_API_KEY = 'voice';
  state.set('voice', new Date(now + 60000).toISOString());
  calls.length = 0;
  const grade = model => exports.routedGeminiFetch('application-writing', model, 'https://test.invalid', {}, 'question');
  assert.equal((await grade('gemini-writing')).status, 200);
  assert.deepEqual(calls, ['questions', 'voice'], 'Shared cooldowns for other work do not block grading');
  assert.ok(state.has('writing:question:gemini-writing'));
  calls.length = 0;
  assert.equal((await grade('gemini-writing')).status, 200);
  assert.deepEqual(calls, ['voice'], 'A writing-model 429 still pauses that key for that model');
  console.log('PASS dual Gemini routing: distinct primary roles, failover, cooldown recovery, and duplicate-key safety.');
} finally { Date.now = realNow; }
