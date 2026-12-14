import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false } });
try {
  const { modules, requiredScore, masteryLength, answerMatches } = await server.ssrLoadModule('/src/pilot/modules.ts');
  assert.deepEqual(modules.map(module => module.id), ['en-b1', 'en-f1', 'hi-b1', 'hi-f1']);
  assert.equal(requiredScore, 9);
  assert.equal(masteryLength, 10);
  for (const module of modules) {
    assert.equal(module.days.length, 6, module.id);
    assert.match(module.days.at(-1).title, /checkpoint/i);
    for (const day of module.days) {
      assert.ok(day.rule && day.specialCase && day.practice && day.model, day.title);
      assert.equal(day.examples.length, 2, day.title);
      assert.equal(day.questions.length, 2 + 2 * masteryLength, day.title);
      assert.equal(new Set(day.questions.map(question => question.prompt)).size, day.questions.length, day.title);
      for (const { prompt, answer, distractors } of day.questions) {
        assert.ok(prompt && answer, day.title);
        assert.equal(distractors.length, 2, prompt);
        assert.ok(distractors.every(Boolean), prompt);
        assert.ok(!distractors.some(option => answerMatches(option, answer)), prompt);
        assert.notEqual(distractors[0], distractors[1], prompt);
      }
    }
  }
  assert.ok(answerMatches('  Do  ', 'do'));
  assert.ok(answerMatches('  कहाँ  ', 'कहाँ'));
  assert.ok(!answerMatches('are', 'is'));
  console.log('PASS: 24 day plans, all question banks, separate retry forms, and answer normalization.');
} finally {
  await server.close();
}
