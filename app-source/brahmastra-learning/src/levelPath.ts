import { studyRpc } from './study';
import type { Feedback, PracticeItem } from './Practice';
import type { PracticeResponse } from './PracticeQuestion';

export type LevelCategory = 'Beginner' | 'Foundation' | 'Intermediate' | 'Advanced' | 'Master' | 'Master Plus';
export type LevelAttempt = {
  id: string;
  language: 'en' | 'hi' | 'both';
  items: PracticeItem[];
  answers: Record<string, Feedback & { rule?: string; rule_usage?: string }>;
  score: number | null;
  passed: boolean | null;
  finished: boolean;
};
export type LevelOverview = {
  level: number;
  category: LevelCategory;
  categoryLevel: number;
  entryGrade: string;
  ready: boolean;
  masterPlus: boolean;
  attempt: LevelAttempt | null;
};

export const getLevelOverview = () => studyRpc<LevelOverview>('level_overview');
export const beginLevel = () => studyRpc<LevelOverview>('begin_level');
export const answerLevel = (attemptId: string, questionId: string, value: PracticeResponse) =>
  studyRpc<Feedback & { rule?: string; rule_usage?: string }>('answer_level', {
    attempt_id: attemptId, question_id: questionId, response: { value },
  });
export const submitLevel = (attemptId: string) =>
  studyRpc<LevelOverview>('submit_level', { attempt_id: attemptId });
