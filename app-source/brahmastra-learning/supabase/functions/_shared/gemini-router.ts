import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import { geminiFetch } from './gemini-usage.ts';

const env = (name: string) => Deno.env.get(name) || '';
const accountFor = (feature: string) => ['current-affairs-daily','editorial-ai','application-writing','practice-review','speaking-coach'].includes(feature) ? 'learning' : 'content';
const keyFor = (feature: string) => accountFor(feature)==='learning'
  ? env('GEMINI_LEARNING_API_KEY') || env('GEMINI_VOICE_API_KEY')
  : env('GEMINI_QUESTION_API_KEY') || env('GEMINI_API_KEY');
export const hasGeminiKey = (feature = '') => Boolean(keyFor(feature));

const client = () => createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
const limited = (reason: string, retryAt?: string) => Response.json({error:reason,retryAt}, {status:429});

export async function routedGeminiFetch(feature: string, model: string, url: string, init: RequestInit, audioEstimate?: number) {
  const account=accountFor(feature),key=keyFor(feature);
  if (!key) return Response.json({error:'Gemini workload key is unavailable'}, {status:503});
  // Do not infer different project quotas from different keys or accounts.
  // No quota-driven key rotation or model hopping.
  const pool=env('GEMINI_SEPARATE_PROJECTS_CONFIRMED')==='true' ? account : 'shared';
  const priority=['application-writing','current-affairs-daily'].includes(feature);
  const estimated=feature==='speaking-coach'&&Number.isSafeInteger(audioEstimate)&&audioEstimate!>0 ? Math.max(4000,audioEstimate!) : typeof init.body==='string' ? new TextEncoder().encode(init.body).length+1024 : 4096;
  const db=client();
  let reservation;
  try {
    const {data,error}=await db.rpc('reserve_smart_gemini',{pool_key:pool,account_key:account,feature_key:feature,
      model_key:model,input_estimate:estimated,priority_call:priority});
    if (error) throw error;
    reservation=data;
  } catch {
    return Response.json({error:'AI quota guard unavailable'}, {status:503});
  }
  if (!reservation?.allowed || !reservation.id) return limited(reservation?.reason || 'budget_unavailable',reservation?.retryAt);
  const headers=new Headers(init.headers);
  headers.set('x-goog-api-key',key);
  let status=0, tokens=0, retry=900;
  try {
    const response=await geminiFetch(feature,model,url,{...init,headers});
    status=response.status;
    if (response.ok) {
      const body=await response.clone().json().catch(()=>null);
      const reported=body?.usageMetadata?.promptTokenCount;
      if(Number.isSafeInteger(reported)&&reported>=0&&reported<=10000000) tokens=reported;
    }
    if(status===429) {
      const h=response.headers.get('Retry-After');
      const seconds=h ? Number(h) : NaN;
      const date=h ? Date.parse(h) : NaN;
      if(Number.isFinite(seconds)&&seconds>0) retry=seconds;
      else if(Number.isFinite(date)) retry=Math.max(60,Math.ceil((date-Date.now())/1000));
      // Explicit provider daily-quota errors should wait until the next reset.
      const data=await response.clone().json().catch(()=>null);
      if(/per.?day|daily|requests_per_day/i.test(JSON.stringify(data?.error?.details??[]))) {
        retry=86400;
      }
    }
    if (status === 429 && feature === 'application-writing') {
      const retryAt = new Date(Date.now() + Math.min(86400, Math.max(60, Math.ceil(retry))) * 1000);
      return limited('provider_rate_limit', retryAt.toISOString());
    }
    return response;
  } finally {
    try {
      const {error}=await db.rpc('finish_smart_gemini',{call_key:reservation.id,status_code:status,
        input_tokens:tokens,retry_seconds:Math.min(86400,Math.max(60,Math.ceil(retry)))});
      if(error) console.warn('AI quota settlement failed');
    } catch { console.warn('AI quota settlement failed'); }
  }
}
