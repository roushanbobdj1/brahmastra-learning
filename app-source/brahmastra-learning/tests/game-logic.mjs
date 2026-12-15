import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/gameLogic.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module:ts.ModuleKind.ESNext, target:ts.ScriptTarget.ES2022 } }).outputText;
const { eligibleGameWords, grammarChoices, wordChoices } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const words = [
  { id:'a', en:'bright', hi:'उज्ज्वल', example:'The bright lamp is on.', level:'Beginner' },
  { id:'b', en:'quiet', hi:'शांत', example:'The quiet room has a desk.', level:'Beginner' },
  { id:'c', en:'calm', hi:'शांत', example:'A calm person can listen.', level:'Beginner' },
  { id:'d', en:'steady', hi:'स्थिर', example:'The steady light is useful.', level:'Beginner' },
  { id:'e', en:'short', hi:'छोटा', example:'The bright lamp is on.', level:'Beginner' },
];
assert.deepEqual(eligibleGameWords('sentence', words).map(word => word.id), ['a','b','c','d'], 'Duplicate sentence prompts are removed');
assert.equal(eligibleGameWords('match', words).length, 5);
const choices = wordChoices(words[0], words, 'en', 42, 4);
assert.equal(choices.length, 4);
assert.equal(new Set(choices.map(word => word.hi)).size, 4, 'Translation choices must be distinct');
assert(choices.some(word => word.id === 'a'), 'The answer remains among the choices');
const grammar = grammarChoices(words[0].example, 42);
assert.equal(grammar.options.length, 3);
assert.equal(new Set(grammar.options).size, 3);
assert(grammar.options.includes(words[0].example));
console.log('PASS games: unique sentence prompts, distinct choices, answer and grammar alternatives.');
