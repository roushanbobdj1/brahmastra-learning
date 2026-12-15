import type { Word } from './journey';

export type GameId = 'match' | 'sentence' | 'speed' | 'memory' | 'grammar';
export type GameLanguage = 'en' | 'hi';
export const normalizeGameText = (value: string) => value.trim().normalize('NFC').toLocaleLowerCase().replace(/\s+/g, ' ');

export function shuffleGameItems<T>(items: T[], seed: number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const other = seed % (index + 1);
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

export function eligibleGameWords(game: GameId, words: Word[]): Word[] {
  if (game !== 'sentence' && game !== 'grammar') return words;
  const seen = new Set<string>();
  return words.filter(word => {
    const example = normalizeGameText(word.example);
    const length = word.example.trim().split(/\s+/).length;
    if (length < 4 || length > 14 || seen.has(example)) return false;
    seen.add(example);
    return true;
  });
}

export function wordChoices(word: Word, bank: Word[], language: GameLanguage, seed: number, count: number): Word[] {
  const meaning = (item: Word) => language === 'en' ? item.hi : item.en;
  const seen = new Set([normalizeGameText(meaning(word))]);
  const others = shuffleGameItems(bank.filter(item => item.id !== word.id), seed + 47).filter(item => {
    const value = normalizeGameText(meaning(item));
    if (!value || seen.has(value)) return false;
    seen.add(value);
    return true;
  }).slice(0, count - 1);
  return shuffleGameItems([word, ...others], seed + 191);
}

export function grammarChoices(sentence: string, seed: number): { options: string[]; explanation: string } {
  const wrong = new Set<string>();
  const rules: [RegExp, string, string][] = [
    [/\bis\b/i, 'are', 'Use “is” with a singular subject.'],
    [/\bare\b/i, 'is', 'Use “are” with a plural subject.'],
    [/\bhas\b/i, 'have', 'Use “has” with a singular subject.'],
    [/\bhave\b/i, 'has', 'Use “have” with a plural subject.'],
    [/\ban\b/i, 'a', 'Check whether the following word needs “a” or “an”.'],
    [/\ba\b/i, 'an', 'Check whether the following word needs “a” or “an”.'],
  ];
  let explanation = 'Check the order of the words in the original sentence.';
  for (const [pattern, replacement, hint] of rules) {
    if (!pattern.test(sentence)) continue;
    const candidate = sentence.replace(pattern, replacement);
    if (normalizeGameText(candidate) !== normalizeGameText(sentence)) {
      wrong.add(candidate);
      explanation = hint;
    }
    if (wrong.size >= 2) break;
  }
  const tokens = sentence.split(/\s+/);
  for (let index = 0; index < tokens.length - 1 && wrong.size < 2; index++) {
    if (normalizeGameText(tokens[index]) === normalizeGameText(tokens[index + 1])) continue;
    const changed = [...tokens];
    [changed[index], changed[index + 1]] = [changed[index + 1], changed[index]];
    const candidate = changed.join(' ');
    if (normalizeGameText(candidate) !== normalizeGameText(sentence)) wrong.add(candidate);
  }
  return { options: shuffleGameItems([sentence, ...[...wrong].slice(0, 2)], seed), explanation };
}
