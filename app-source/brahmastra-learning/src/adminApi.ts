import { supabase } from './api';

export type EntryType = 'lesson' | 'question' | 'article';
export type Stage = 'draft' | 'published' | 'archived';
export type EntryData = {
  title?: string; description?: string; track?: string; kind?: string; mode?: string;
  prompt?: string; level?: string; explanation?: string; options?: string[]; answer?: number;
  topic?: string; source?: string; sourceTitle?: string; eventDate?: string; verified?: boolean; verifiedAt?: string;
  category?: string; minutes?: number; position?: number; examples?: string[][]; model?: string;
  speaking?: { prompt: string; seconds: number[]; checklist: string[] };
  summary?: string; paragraphs?: string[]; action?: string; scheduledFor?: string;
};
export type Entry = {
  id: string; type: EntryType; stage: Stage; data: EntryData; origin: 'manual' | 'gemini' | 'starter';
  revision: number; changed_at: string; usage?: { daily: number; weekly: number };
};
export type Version = Pick<Entry, 'id' | 'stage' | 'revision' | 'data' | 'changed_at'>;
export type Category = 'en' | 'hi' | 'gk' | 'current';
export type GenerationSettings = { enabled: boolean; run_time: string; counts: Record<Category, number>; auto_language: boolean };
export type Learner = { id: string; email: string; created_at: string; last_sign_in_at: string | null; administrator: boolean; track: string | null; goal: number | null; timezone: string | null; lessons: number; quizzes: number };
export type UserList = { total: number; admins: number; users: Learner[] };
export const getUsers = (page: number, search: string) => rpc<UserList>('admin_users', { page_no: page, query_text: search });
export type AdaptiveResult = {
  requested: number; generated: number; saved: number; published?: number;
  course?: { requested: number; generated: number; published: number; reasons: string[];
    vocabulary?: {requested:number;generated:number;published:number;error?:string} };
  coverage: { category: Category; level: string | null; daily: number; weekly: number;
    daily_target: number; weekly_target: number; gap: number }[];
  jobs: { category: Category; count: number }[];
  reasons: { category: Category; code: string }[];
};
export type Overview = {
  drafts: number; published: number; questions: number;
  runs: { id: string; scope: string; status: string; count: number; started_at: string; adaptive_result?: AdaptiveResult | null }[];
  settings: GenerationSettings;
  coverage: { kind: string; topic: string; total: number }[];
};

async function rpc<T>(name: string, params: Record<string, unknown> = {}) {
  if (!supabase) throw new Error('Connect Supabase to use Content Studio.');
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw new Error(error.message);
  return data as T;
}

export const checkAdmin = () => rpc<boolean>('is_content_admin');

export const getOverview = () => rpc<Overview>('editorial_overview');
export const getEntries = (type: EntryType, stage: string, search: string, page: number) =>
  rpc<{ entries: Entry[]; total: number }>('editorial_list', { entry_type: type, stage_filter: stage, search_text: search, page_no: page });
export const getHistory = (id: string) => rpc<Version[]>('editorial_history', { entry_id: id });
export const saveEntry = (type: EntryType, entry: Entry | null, data: EntryData, action: 'draft' | 'publish' | 'archive') =>
  rpc<Entry>('editorial_save', { entry_id: entry?.id ?? null, expected_revision: entry?.revision ?? null, entry_type: type, body: data, action });
export const publishBatch = (selection: Entry[]) => rpc<number>('editorial_publish_batch', {
  selection: selection.map(({ id, revision }) => ({ id, revision })),
});
export const saveAutomation = (settings: GenerationSettings) => rpc<void>('editorial_settings', {
  active: settings.enabled, local_time: settings.run_time, amounts: settings.counts, publish_language: settings.auto_language,
});

export async function generateBatch(params: { type?: EntryType; category?: Category; topic?: string; level?: string; count?: number }) {
  if (!supabase) throw new Error('Connect Supabase to use AI generation.');
  const { data, error } = await supabase.functions.invoke<{ count?: number; skipped?: boolean; incomplete?: boolean }>('editorial-ai', { body: params });
  if (error) {
    const details = error.context instanceof Response ? await error.context.json().catch(() => null) : null;
    throw new Error(details?.error || error.message);
  }
  return data;
}
