export type Question = {
  prompt: string;
  answer: string;
  distractors: string[];
  feedback?: string;
};

export type Day = {
  title: string;
  rule: string;
  specialCase: string;
  examples: string[];
  practice: string;
  model: string;
  questions: Question[];
};

export type PilotModule = { id: string; track: 'en' | 'hi'; title: string; topic?: string; days: Day[] };

// Keep each authored question and its alternatives together for editorial review.
export function day(title: string, rule: string, specialCase: string, examples: string[],
  practice: string, model: string, bank: string): Day {
  const questions = bank.trim().split('\n').map(line => {
    const [prompt, answer, ...distractors] = line.split('|').map(part => part.trim());
    return { prompt, answer, distractors };
  });
  return { title, rule, specialCase, examples, practice, model, questions };
}
