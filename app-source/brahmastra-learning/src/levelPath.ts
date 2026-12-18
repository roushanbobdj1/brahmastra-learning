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
export type LevelLesson = {topic:string;rule:string;example:string;objective:string};
export type LevelOverview = {
  level: number;
  ownerDraftRelease?: boolean;
  attemptSize?: number;
  category: LevelCategory;
  categoryLevel: number;
  entryGrade: string;
  ready: boolean;
  masterPlus: boolean;
  assessment:'practice'|'revision'|'mastery';
  curriculum: Partial<Record<'en'|'hi',LevelLesson>>;
  generationStatus:'ready'|'paused'|'quota_wait'|'preparing';
  nextLevel:number; nextReady:boolean; mappedLevel:number;
  stats:{passed:number;answered:number;accuracy:number|null};
  weakTopics:{language:'en'|'hi';skill:string;seen:number;correct:number;last_feedback:Feedback|null}[];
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

export type WeakRevision = {id:string;item:PracticeItem;feedback:Feedback|null};
export const beginWeakRevision=()=>studyRpc<WeakRevision|null>('begin_level_weak_revision');
export const answerWeakRevision=(revisionId:string,value:PracticeResponse)=>studyRpc<Feedback>('answer_level_weak_revision',{revision_id:revisionId,response:{value}});

export type LevelHistoryRow={id:string;level:number;language:'en'|'hi'|'both';score:number|null;passed:boolean;total:number;day:string;created_at:string};
export type LevelDashboardData={overview:LevelOverview;today:string;streak:number;passedToday:number;answeredToday:number;history:LevelHistoryRow[]};
export const getLevelDashboard=()=>studyRpc<LevelDashboardData>('level_dashboard');

export type LevelStudyTime={secondsToday:number;passedDays:number};
export const getLevelStudyTime=()=>studyRpc<LevelStudyTime>('level_study_time');
export const pingLevelStudy=(sessionToken:string)=>studyRpc<number>('level_study_ping',{session_token:sessionToken});
export type OfflineLevelResult={level:number;score:number;total:number;passed:boolean;alreadyFinished:boolean};
export const submitOfflineLevel=(attemptId:string,picks:Record<string,PracticeResponse>)=>studyRpc<OfflineLevelResult>('submit_offline_level',{attempt_id:attemptId,picks});
