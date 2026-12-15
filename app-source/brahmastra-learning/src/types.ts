export type Track = 'en' | 'hi';
export type Section = 'home' | 'learn' | 'quiz' | 'knowledge' | 'settings' | 'placement' | 'admin' | 'setup' | 'words' | 'games' | 'leaderboard' | 'progress';
export const levels = ['Beginner', 'Foundation', 'Intermediate', 'Advanced', 'Master'] as const;
export type Level = typeof levels[number];
export type QuizMode = 'daily' | 'weekly';

export type Article = {
  id: string;
  kind: 'GK' | 'Skill';
  category: string;
  title: string;
  summary: string;
  paragraphs: string[];
  action: string;
  source?: string;
  sourceTitle?: string;
  dateBasis?: string;
  sourcePublishedAt?: string;
  eventDate?: string;
  verifiedAt?: string;
};

export type Question = {
  id: string;
  kind: Track | 'gk' | 'skill';
  topic?: string;
  skill?: string;
  prompt: string;
  options: string[];
  source?: string;
  sourceTitle?: string;
  dateBasis?: string;
  sourcePublishedAt?: string;
  eventDate?: string;
  verifiedAt?: string;
};

export type QuestionWithAnswer = Question & { answer: number; explanation: string };

export type Quiz = { day: string; questions: (Question & Partial<QuestionWithAnswer>)[]; revision?: boolean; result?: Result | null; edition?: string; timing?: import('./ChallengeBoard').ChallengeTiming | null };
export type Result = {
  day: string;
  score: number;
  total: number;
  answers: Record<string, { selected: number; correct: number; explanation: string }>;
};
export type Profile = { track: Track; goal: number; timezone: string };
export type Reminder = { enabled: boolean; local_time: string; weekdays: number[]; timezone: string };
export type LearningPlan = {
  display_name: string;
  language: 'en' | 'hi' | 'both';
  knowledge: 'gk' | 'current' | 'both';
  start_level: Level;
  target_level: Level;
  target_days: number;
  minutes: number;
  leaderboard: boolean;
  created_at: string;
  theme?: 'violet' | 'ocean' | 'sunset' | 'forest';
};
export type WordReview = { word_id: string; next_on: string; strength: number };
