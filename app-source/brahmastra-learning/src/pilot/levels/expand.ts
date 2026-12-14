import type { Day, PilotModule, Question } from '../curriculum';

const people = ['Asha', 'Kabir', 'Meera', 'Dev', 'Ira', 'Ravi', 'Noor', 'Jay', 'Tara', 'Amir', 'Ria',
  'Neel', 'Zoya', 'Aman', 'Diya', 'Arun', 'Anu', 'Manav', 'Sara', 'Rehan', 'Ritu', 'Kavya'];
const hindiPeople = ['आशा', 'कबीर', 'मीरा', 'देव', 'इरा', 'रवि', 'नूर', 'जय', 'तारा', 'आमिर', 'रिया',
  'नील', 'ज़ोया', 'अमन', 'दिया', 'अरुण', 'अनु', 'मानव', 'सारा', 'रेहान', 'ऋतु', 'काव्या'];
const places = ['Pune', 'Jaipur', 'Patna', 'Kochi', 'Surat', 'Delhi', 'Ranchi', 'Indore', 'Bhopal', 'Goa', 'Mysuru',
  'Agra', 'Nagpur', 'Chennai', 'Panaji', 'Gaya', 'Lucknow', 'Raipur', 'Nashik', 'Kota', 'Udaipur', 'Mumbai'];
const hindiPlaces = ['पुणे', 'जयपुर', 'पटना', 'कोच्चि', 'सूरत', 'दिल्ली', 'राँची', 'इंदौर', 'भोपाल', 'गोवा', 'मैसूर',
  'आगरा', 'नागपुर', 'चेन्नई', 'पणजी', 'गया', 'लखनऊ', 'रायपुर', 'नासिक', 'कोटा', 'उदयपुर', 'मुंबई'];
const projects = ['the book swap', 'the class exhibition', 'the poetry meetup', 'the science fair', 'the open library', 'the campus tour',
  'the quiz night', 'the art workshop', 'the sports day', 'the reading club', 'the repair café', 'the craft morning', 'the school play',
  'the music recital', 'the debate round', 'the photo walk', 'the garden project', 'the welcome session', 'the study group',
  'the volunteer drive', 'the chess tournament', 'the drama workshop'];
const hindiProjects = ['पुस्तक अदला-बदली', 'कक्षा प्रदर्शनी', 'कविता गोष्ठी', 'विज्ञान मेला', 'खुला पुस्तकालय', 'परिसर भ्रमण',
  'प्रश्नोत्तरी', 'कला कार्यशाला', 'खेल दिवस', 'पठन समूह', 'मरम्मत शिविर', 'शिल्प सत्र', 'विद्यालय नाटक',
  'संगीत प्रस्तुति', 'वाद-विवाद', 'फ़ोटो भ्रमण', 'बागवानी परियोजना', 'स्वागत सत्र', 'अध्ययन समूह', 'स्वयंसेवा अभियान',
  'शतरंज प्रतियोगिता', 'रंगमंच कार्यशाला'];
const vowels = ['apple', 'orange', 'egg', 'idea', 'envelope', 'umbrella', 'actor', 'island', 'answer', 'apron', 'ant',
  'owl', 'eagle', 'oven', 'animal', 'image', 'artist', 'insect', 'engine', 'accident', 'office', 'event'];
const nouns = ['book', 'cup', 'notebook', 'pen', 'bag', 'chair', 'desk', 'ticket', 'key', 'map', 'lamp',
  'bottle', 'ball', 'kite', 'plate', 'box', 'folder', 'shirt', 'coat', 'card', 'phone', 'pencil'];

type Track = PilotModule['track'];
type Card = {
  title: string; rule: string; special: string; task: string;
  answer: string; wrong: string[]; transfer: string;
};

function fill(text: string, track: Track, index: number): string {
  const hindi = track === 'hi';
  const dictionary: Record<string, string> = {
    person: (hindi ? hindiPeople : people)[index],
    peer: (hindi ? hindiPeople : people)[(index + 7) % people.length],
    place: (hindi ? hindiPlaces : places)[index],
    project: hindi ? '‘' + hindiProjects[index] + '’ कार्यक्रम' : projects[index],
    item: nouns[index], vowel: vowels[index],
    day: String(index + 1), number: String(3 + index),
    group: String(15 + index), total: String(30 + index),
    time: (9 + index % 3) + ':' + String((index * 7) % 60).padStart(2, '0'),
  };
  return text.replace(/@([a-z]+)/g, (token, key: string) => {
    if (!(key in dictionary)) throw new Error('Unknown curriculum context ' + token);
    return dictionary[key];
  });
}

function sentence(text: string) {
  return text.replace(/^[a-z]/, letter => letter.toUpperCase());
}

function oneWordGap(choices: string[]) {
  const words = choices.map(choice => choice.split(/\s+/));
  const correct = words[0];
  if (correct.length < 3 || words.some(candidate => candidate.length !== correct.length)) return;
  const differences = correct.flatMap((word, index) => words.some(candidate => candidate[index] !== word) ? [index] : []);
  if (differences.length !== 1) return;
  const spot = differences[0];
  const options = words.map(candidate => candidate[spot]);
  if (new Set(options).size !== options.length || options.some(option => !/^[\p{L}\p{M}’'-]+$/u.test(option))) return;
  return { stem: correct.map((word, index) => index === spot ? '___' : word).join(' '), options };
}

function question(card: Card, track: Track, index: number, dayIndex: number): Question {
  const context = (index + dayIndex * 3) % people.length;
  const render = (text: string) => fill(text, track, context);
  const task = render('@person · @place — ' + card.task);
  const answer = sentence(render(card.answer));
  const distractors = card.wrong.map(choice => sentence(render(choice)));
  const basic = { prompt: task, answer, distractors };
  if (index < 2) return basic;

  const variant = (index - 2) % 5;
  if (variant === 1 || variant === 4) {
    return { ...basic, prompt: task + '\nDraft sudhaaro: “' + distractors[index % 2] + '”' };
  }
  if (variant === 2) {
    const gap = oneWordGap([answer, ...distractors]);
    if (gap) {
      const [word, ...otherWords] = gap.options;
      return { prompt: task + '\nMissing word: ' + gap.stem, answer: word, distractors: otherWords,
        feedback: 'Poora example: ' + answer };
    }
  }
  if (variant === 3) {
    const fits = Math.floor((index - 2) / 5) % 2 === 0;
    const choices = ['Haan, goal poora hota hai.', 'Nahin, change chahiye.'];
    return {
      prompt: task + '\nKya yeh response goal poora karta hai? “' + (fits ? answer : distractors[0]) + '”',
      answer: choices[fits ? 0 : 1], distractors: [choices[fits ? 1 : 0]],
      feedback: 'Sahi model: ' + answer,
    };
  }
  return basic;
}

function toDay(card: Card, track: Track, index: number): Day {
  const questions = Array.from({ length: 22 }, (_, questionIndex) => question(card, track, questionIndex, index));
  const rule = fill(card.rule, track, index * 3);
  const specialCase = fill(card.special, track, index * 3);
  const model = sentence(fill(card.answer, track, (index * 3 + 9) % people.length));
  return {
    title: card.title, rule, specialCase,
    examples: [questions[0].answer + ' — ' + rule, questions[1].answer + ' — Isi rule ka doosra example.'],
    practice: fill(card.transfer, track, (index * 3 + 9) % people.length),
    model, questions,
  };
}

function checkpoint(name: string, cards: Card[], track: Track): Day {
  const review = (form: number) => cards.flatMap((card, dayIndex) => [
    question(card, track, form, dayIndex), question(card, track, form + 1, dayIndex),
  ]);
  return {
    title: name + ' · Checkpoint',
    rule: cards.map((card, index) => card.title + ': ' + fill(card.rule, track, index * 3)).join('\n'),
    specialCase: cards.map((card, index) => card.title + ': ' + fill(card.special, track, index * 3)).join('\n'),
    examples: [question(cards[0], track, 2, 0).answer, question(cards[4], track, 2, 4).answer],
    practice: 'Is week ke pehle aur aakhri rule ko ek chhote dialogue ya message mein use karo. Phir dono patterns ko mark karke apna jawab check karo.',
    model: sentence(fill(cards[0].answer, track, 7)) + '\n' + sentence(fill(cards[4].answer, track, 19)),
    questions: [question(cards[0], track, 0, 0), question(cards[4], track, 0, 4), ...review(4), ...review(19)],
  };
}

// A block starts with module code and name, followed by five authored day cards.
// Each card supplies its own rule, exception, contextual question, and applied task.
export function expandModules(track: Track, source: string): PilotModule[] {
  return source.trim().split(/\n\s*\n/).map(block => {
    const [header, ...rows] = block.split('\n');
    const [code, title] = header.split('|').map(field => field.trim());
    if (!/^[BFIAM][1-5]$/.test(code) || !title || rows.length !== 5) throw new Error('Invalid module ' + header);
    const cards = rows.map(row => {
      const fields = row.split('|').map(field => field.trim());
      if (fields.length !== 8 || !fields.every(Boolean)) throw new Error('Incomplete lesson card: ' + row);
      const [title, rule, special, task, answer, firstWrong, secondWrong, transfer] = fields;
      return { title, rule, special, task, answer, wrong: [firstWrong, secondWrong], transfer };
    });
    const levels = { B: 'Beginner', F: 'Foundation', I: 'Intermediate', A: 'Advanced', M: 'Master' };
    const band = levels[code[0] as keyof typeof levels];
    return {
      id: track + '-' + code.toLowerCase(), track, title: band + ' ' + code, topic: title,
      days: [...cards.map((card, index) => toDay(card, track, index)), checkpoint(title, cards, track)],
    };
  });
}
