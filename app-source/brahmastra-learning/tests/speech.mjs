import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import ts from 'typescript';

const requests = [];
const sources = [];
const browserSpeech = [];
const listeners = new Map();
const preferences = new Map([['brahmastra-local-voices', '{"hi":"satvik"}']]);
let resumes = 0;

class MockAudioContext {
  destination = {};
  resume() { resumes++; return Promise.resolve(); }
  decodeAudioData() { return Promise.resolve({ length: 2400 }); }
  createBufferSource() {
    const source = { playbackRate: {}, connect() {}, disconnect() {},
      start() { sources.push(this); }, stop() { this.stopped = true; } };
    return source;
  }
}

globalThis.AudioContext = MockAudioContext;
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.window = { AudioContext: MockAudioContext, SpeechSynthesisUtterance,
  speechSynthesis: { cancel() {}, getVoices: () => [{ lang: 'hi-IN' }, { lang: 'en-IN' }],
    speak(utterance) { browserSpeech.push(utterance); utterance.onstart?.(); } }, setTimeout, clearTimeout };
globalThis.document = {
  hidden: false,
  addEventListener(type, callback) { listeners.set(type, callback); },
  removeEventListener(type) { listeners.delete(type); },
};
globalThis.localStorage = { getItem: key => preferences.get(key), setItem: (key, value) => preferences.set(key, value) };
globalThis.voiceTestClient = { functions: { invoke(name, args) {
  assert.equal(name, 'lesson-voice');
  return new Promise(resolve => requests.push({ ...args, resolve }));
} } };

const source = readFileSync(new URL('../src/speech.ts', import.meta.url), 'utf8')
  .replace("import { FunctionsHttpError } from '@supabase/supabase-js';", 'class FunctionsHttpError extends Error {}')
  .replace("import { supabase } from './api';", 'const supabase = globalThis.voiceTestClient;');
const js = ts.transpile(source, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 });
const { savedVoice, chooseVoice, playSpeech, prefetchSpeech, stopSpeech } =
  await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

const complete = async (request = requests.at(-1)) => {
  request.resolve({ data: new Blob(['audio']) });
  await delay(0);
};
assert.equal(savedVoice('hi'), 'Puck');
assert.equal(savedVoice('en'), 'Kore');

const prompt = 'कौन-सा सही है? (A) हाँ';
prefetchSpeech(prompt, 'hi');
await delay(0);
assert.equal(requests.length, 0, 'Prefetch must not spend the daily TTS quota');
assert.equal(resumes, 0, 'Prefetch must not play audio');

let ended = 0;
playSpeech(prompt, 'hi', { end: () => ended++ });
assert.equal(resumes, 1, 'Playback unlock must run during the tap');
assert.equal(requests.length, 1);
assert.deepEqual(requests[0].body, { text: prompt, language: 'hi', voice: 'Puck' });
await complete();
assert.equal(sources.length, 1);
sources[0].onended();
assert.equal(ended, 1);

playSpeech(prompt, 'hi', {}, .68);
await delay(0);
assert.equal(requests.length, 1, 'Slow playback reuses the same Gemini response');
assert.equal(sources.at(-1).playbackRate.value, .68 / .86);
chooseVoice('hi', 'Kore');
assert.equal(sources.at(-1).stopped, true);
playSpeech(prompt, 'hi');
assert.equal(requests.at(-1).body.voice, 'Kore');
stopSpeech();
await complete();
assert.equal(sources.length, 2, 'Audio that completes after Stop must stay silent');

playSpeech('Hello! Welcome to Brahmastra.');
assert.deepEqual(requests.at(-1).body, { sample: 'welcome' });
await complete();
document.hidden = true;
listeners.get('visibilitychange')();
assert.equal(sources.at(-1).stopped, true);
document.hidden = false;

const cancel = prefetchSpeech('Next question', 'en', 10);
cancel();
await delay(15);
assert.equal(requests.length, 3);

let error = '';
let browserStarts = 0;
playSpeech('Try again', 'en', { start: () => browserStarts++, error: value => { error = value; } });
requests.at(-1).resolve({ error: new Error('offline') });
await delay(0);
assert.equal(browserSpeech.at(-1).text, 'Try again');
assert.equal(browserSpeech.at(-1).lang, 'en-IN');
assert.equal(browserStarts, 1);
assert.equal(error, '');
browserSpeech.at(-1).onend();
playSpeech('Try again');
await complete();
assert.equal(sources.length, 4);

console.log('PASS: quota-safe Listen, bilingual requests, replay, slow playback, stop, welcome and browser fallback.');
