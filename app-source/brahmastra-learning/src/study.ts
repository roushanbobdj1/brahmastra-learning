import { supabase } from './api';

export type StudyTask = { lesson_id: string; minutes: number; completed_on: string | null };
export type StudyDay = {
  number: number;
  target_minutes: number;
  assigned_on: string;
  completed_on: string | null;
  tasks: StudyTask[];
};
export type StudyCourse = {
  today: string;
  accessible_lessons?: string[];
  days: StudyDay[];
  activity: Record<string, number>;
  attempts: { lesson_id: string; status: 'passed' | 'retry'; score: number; created_at: string }[];
};

export async function studyRpc<T>(name: string, args?: Record<string, unknown>) {
  if (!supabase) throw new Error('Study sync is unavailable.');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export function studyMinutes(course: StudyCourse, today: string) {
  return course.days.flatMap(day => day.tasks).filter(task => task.completed_on === today)
    .reduce((total, task) => total + task.minutes, 0);
}

