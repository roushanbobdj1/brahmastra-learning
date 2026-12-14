import { createClient } from 'npm:@supabase/supabase-js@2.95.3';

type UsageDatabase = {
  public: {
    Tables: Record<never, never>;
    Views: Record<never, never>;
    Functions: {
      record_gemini_call: {
        Args: {
          feature_key: string;
          model_key: string;
          status_code: number;
          prompt_tokens: number;
          response_tokens: number;
          billed_tokens: number;
        };
        Returns: null;
      };
    };
  };
};

let meter: ReturnType<typeof createClient<UsageDatabase>> | undefined;

async function record(feature: string, model: string, status: number, usage?: Record<string, unknown>) {
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) return;
    meter ??= createClient<UsageDatabase>(url,key,{auth:{persistSession:false}});
    const count = (name: string) => {
      const value = usage?.[name];
      return typeof value==='number' && Number.isSafeInteger(value) && value>=0 ? value : 0;
    };
    const { error } = await meter.rpc('record_gemini_call',{
      feature_key:feature,model_key:model,status_code:status,prompt_tokens:count('promptTokenCount'),
      response_tokens:count('candidatesTokenCount'),billed_tokens:count('totalTokenCount'),
    }).abortSignal(AbortSignal.timeout(2000));
    if (error) console.warn('Gemini usage could not be recorded:',error.code);
  } catch {
    console.warn('Gemini usage could not be recorded');
  }
}

export async function geminiFetch(feature: string, model: string, url: string, init: RequestInit) {
  let response: Response;
  try { response = await fetch(url,init); }
  catch (error) {
    await record(feature,model,0);
    throw error;
  }
  const payload = response.ok ? await response.clone().json().catch(() => null) : null;
  await record(feature,model,response.status,payload?.usageMetadata);
  return response;
}

// Keep interactive assessments within the Edge Function's request window.
export function assessmentThinking(model: string) {
  if (/^gemini-3(?:[.-]|$)/.test(model)) return { thinkingConfig: { thinkingLevel: 'low' } };
  if (model.startsWith('gemini-2.5-flash')) return { thinkingConfig: { thinkingBudget: 0 } };
  return {};
}
