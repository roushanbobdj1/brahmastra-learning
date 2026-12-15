import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const storage = new Map([['brahmastra-practice-volume', '0.6'], ['brahmastra-games-sound', 'off']]);
let oscillators = 0, contexts = 0, peak = 0, master;
function param() { return { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime(value) { peak = Math.max(peak, value); } }; }
class MockAudio {
  state = 'suspended';
  currentTime = 1;
  destination = {};
  constructor() { contexts++; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  createGain() {
    const node = { gain: param(), connect(target) { return target; }, disconnect() {} };
    if (!master) master = node;
    return node;
  }
  createDynamicsCompressor() {
    return { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect(target) { return target; } };
  }
  createOscillator() {
    return { frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect(target) { return target; }, disconnect() {}, start() { oscillators++; }, stop() {} };
  }
}
globalThis.window = { localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }, AudioContext: MockAudio };
const source = await readFile(new URL('../src/appSound.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
const sound = await import(moduleUrl);
assert.equal(sound.getSoundVolume(), 0, 'Existing mute is respected');
sound.playSound('correct');
assert.equal(oscillators, 0, 'Muted sound is not played');
let changes = 0;
const unsubscribe = sound.subscribeSoundVolume(() => changes++);
sound.toggleSound();
await Promise.resolve();
assert.equal(sound.getSoundVolume(), .6, 'Unmute restores previous volume');
assert.equal(oscillators, 1, 'First gesture resumes suspended audio and plays');
sound.setSoundVolume(1);
sound.playSound('tap');
sound.playSound('tap');
assert.equal(oscillators, 2, 'Duplicate tap sounds are suppressed');
sound.playSound('correct');
assert.equal(oscillators, 5, 'Correct answer uses a three-note cue');
assert.equal(peak, .55, 'Audible peak is substantially above old .045 game gain');
assert.equal(contexts, 1, 'All sounds share one AudioContext');
assert.equal(master.gain.value, 1, 'Maximum volume uses full master gain');
sound.setSoundVolume(0);
assert.equal(master.gain.value, 0, 'Mute silences already scheduled notes');
sound.playSound('finish');
assert.equal(oscillators, 5, 'Mute applies to every cue');
sound.toggleSound();
assert.equal(sound.getSoundVolume(), 1, 'Unmute restores the last selected volume');
sound.setSoundVolume(4);
assert.equal(sound.getSoundVolume(), 1);
sound.setSoundVolume(NaN);
assert.equal(sound.getSoundVolume(), 1);
assert.equal(storage.get('brahmastra-sound-volume'), '1');
const beforeNav = oscillators;
sound.playSound('nav');
assert.equal(oscillators,beforeNav+2,'Navigation has a distinct two-note cue');
sound.setSoundVolume(0);
sound.playSound('nav');
assert.equal(oscillators,beforeNav+2,'Navigation respects global mute');
sound.setSoundVolume(1);
const restored = await import(moduleUrl + '#reload');
assert.equal(restored.getSoundVolume(), 1, 'Global preference wins after reload');
assert.equal(changes, 6);
unsubscribe();
console.log('PASS global sound: legacy mute, volume persistence, first gesture, shared context, audible gain, deduplication and mute.');

const [practice,question,settings,css]=await Promise.all(['Practice.tsx','PracticeQuestion.tsx','Settings.tsx','practice.css'].map(p=>readFile(new URL('../src/'+p,import.meta.url),'utf8')));
assert.doesNotMatch(practice,/soundControl|practice-sound|App sound volume|useSoundVolume/,'No duplicate sound controls in practice');
assert.doesNotMatch(question,/soundControl/);
assert.doesNotMatch(css,/\.practice-sound/);
assert.match(practice,/playPracticeSound\(cue\)/,'Practice sound still uses shared audio');
assert.match(practice,/sound\(result\.correct\?/,'Correct/incorrect feedback remains');
assert.match(settings,/Enable sound effects/,'Global sound preference retained');
console.log('PASS practice uses global sound preferences without duplicate controls.');
