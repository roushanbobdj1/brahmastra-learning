import { englishBeginner } from './englishBeginner';
import { englishFoundation } from './englishFoundation';
import { hindiBeginner } from './hindiBeginner';
import { hindiFoundation } from './hindiFoundation';

export const modules = [englishBeginner, englishFoundation, hindiBeginner, hindiFoundation];
export const requiredScore = 9;
export const masteryLength = 10;

export function answerMatches(actual: string, expected: string) {
  const normalize = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  return normalize(actual) === normalize(expected);
}
