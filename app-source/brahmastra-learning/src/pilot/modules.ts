import { englishBeginner } from './englishBeginner';
import { englishFoundation } from './englishFoundation';
import { hindiBeginner } from './hindiBeginner';
import { hindiFoundation } from './hindiFoundation';
import { englishEarly } from './levels/englishEarly';
import { englishIntermediate } from './levels/englishIntermediate';
import { englishMaster, englishUpper } from './levels/englishUpper';
import { hindiEarly } from './levels/hindiEarly';
import { hindiIntermediate } from './levels/hindiIntermediate';
import { hindiMaster, hindiUpper } from './levels/hindiUpper';

const moduleOrder = 'bfiam';

export const modules = [
  englishBeginner, englishFoundation, ...englishEarly, ...englishIntermediate, ...englishUpper, ...englishMaster,
  hindiBeginner, hindiFoundation, ...hindiEarly, ...hindiIntermediate, ...hindiUpper, ...hindiMaster,
].sort((a, b) => a.track.localeCompare(b.track) ||
  moduleOrder.indexOf(a.id[3]) - moduleOrder.indexOf(b.id[3]) || Number(a.id[4]) - Number(b.id[4]));

export const requiredScore = 9;
export const masteryLength = 10;

export function answerMatches(actual: string, expected: string) {
  const normalize = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  return normalize(actual) === normalize(expected);
}
