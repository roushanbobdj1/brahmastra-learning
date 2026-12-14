import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = (await readFile(new URL('../supabase/functions/lesson-voice/index.ts', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } }).outputText;
let handler;
const Deno = { env: { get: key => ({ APP_ORIGIN: 'https://app.test', SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service' })[key] }, serve: callback => { handler = callback; } };
const calls = [];
const audio = new Blob(['RIFFcachedWAVE']);
const createClient = () => ({
  auth: { getUser: async () => ({ data: { user: { id: 'learner', is_anonymous: false } } }) },
  storage: { from: bucket => ({ download: async clip => { calls.push({ bucket, clip }); return { data: bucket === 'course-voice' ? audio : null }; } }) },
  rpc: async name => { throw new Error('Cached audio must not reserve quota: ' + name); },
});
new Function('Deno', 'createClient', 'routedGeminiFetch', 'hasGeminiKey', code)(Deno, createClient,
  () => { throw new Error('Cached audio must not call Gemini'); }, () => true);
const request = authorization => new Request('https://app.test/functions/v1/lesson-voice', {
  method: 'POST', headers: { Origin: 'https://app.test', ...(authorization ? { Authorization: authorization } : {}) },
  body: JSON.stringify({ text: 'Good morning, Ms Rao. See you tomorrow.', language: 'en', voice: 'Kore' }),
});
assert.equal((await handler(request())).status, 401, 'A warmed clip still requires authentication');
assert.equal(calls.length, 0, 'Unauthenticated users cannot probe storage');
const result = await handler(request('Bearer valid'));
assert.equal(result.status, 200);
assert.equal(await result.text(), 'RIFFcachedWAVE');
assert.equal(result.headers.get('Content-Type'), 'application/octet-stream');
assert.equal(calls.length, 1);
assert.equal(calls[0].bucket, 'course-voice');
assert.match(calls[0].clip, /^[0-9a-f]{64}\.wav$/);
console.log('PASS warmed course audio: authenticated reuse, no new quota, no Gemini call.');
