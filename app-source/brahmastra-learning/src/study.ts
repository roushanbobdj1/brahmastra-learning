import { supabase } from './api';

export async function studyRpc<T>(name: string, args?: Record<string, unknown>) {
  if (!supabase) throw new Error('Study sync is unavailable.');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
