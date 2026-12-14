import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false } });
try {
  const { modules, requiredScore, masteryLength, answerMatches } = await server.ssrLoadModule('/src/pilot/modules.ts');
  const expected = ['en','hi'].flatMap(track =>
    [...'bfiam'].flatMap(band => Array.from({ length: 5 }, (_, index) => track + '-' + band + (index + 1))));
  assert.deepEqual(modules.map(module => module.id), expected);
  assert.equal(modules.reduce((sum, module) => sum + module.days.length, 0), 300);
  const pilotIds = new Set(['en-b1', 'en-f1', 'hi-b1', 'hi-f1']);
  let generatedDays = 0;
  assert.equal(requiredScore, 9);
  assert.equal(masteryLength, 10);
  for (const module of modules) {
    assert.equal(module.days.length, 6, module.id);
    assert.match(module.days.at(-1).title, /checkpoint/i);
    for (const day of module.days) {
      assert.ok(day.rule && day.specialCase && day.practice && day.model, day.title);
      assert.ok(![day.rule, day.specialCase, day.practice, day.model, ...day.examples].some(text => /@[a-z]+/.test(text)), day.title);
      if (!pilotIds.has(module.id)) {
        generatedDays++;
        assert.ok(day.questions.slice(2, 12).some(question => question.distractors.length === 1), day.title);
        assert.ok(day.questions.slice(12, 22).some(question => question.distractors.length === 1), day.title);
      }
      assert.equal(day.examples.length, 2, day.title);
      assert.equal(day.questions.length, 2 + 2 * masteryLength, day.title);
      assert.equal(new Set(day.questions.map(question => question.prompt)).size, day.questions.length, day.title);
      for (const { prompt, answer, distractors } of day.questions) {
        assert.ok(prompt && answer, day.title);
        assert.ok(distractors.length === 1 || distractors.length === 2, prompt);
        assert.ok(distractors.every(Boolean), prompt);
        assert.ok(!distractors.some(option => answerMatches(option, answer)), prompt);
        assert.equal(new Set(distractors).size, distractors.length, prompt);
        assert.ok(![prompt, answer, ...distractors].some(text => /@[a-z]+/.test(text)), prompt);
      }
    }
  }
  assert.equal(generatedDays, 276);
  assert.ok(answerMatches('  Do  ', 'do'));
  assert.ok(answerMatches('  कहाँ  ', 'कहाँ'));
  assert.ok(!answerMatches('are', 'is'));
  const coverage = JSON.parse(await readFile(new URL('../practice-coverage.json', import.meta.url)));
  assert.equal(coverage.length, 300);
  assert.equal(new Set(coverage.map(cell => `${cell.step}:${cell.language}`)).size, 300);
  for (let step = 1; step <= 150; step++) {
    for (const language of ['en','hi']) {
      const cell = coverage.find(row => row.step === step && row.language === language);
      assert.ok(cell?.questions >= 90, `Insufficient ${language} practice at step ${step}`);
    }
  }
  console.log('PASS: 150 steps with at least 90 authored question instances in each language; source answers and distractors validated.');
} finally {
  await server.close();
}
