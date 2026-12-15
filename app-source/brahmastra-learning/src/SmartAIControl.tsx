import { useEffect,useState } from 'react';
import { studyRpc } from './study';
import { message } from './ui';
type Pool={pool:string;rpm:number;rpd:number;tpm:number;used:number;throttled:number;reserved_percent:number;cooldown_until:string};
type State={settings:{enabled:boolean;daily_budget:number;target:number};pools:Pool[];
 today:{jobs:number;requested:number;accepted:number;failed:number};recent:{id:string;step:number;language:string;status:string;accepted:number;requested:number;error_code:string|null}[]};
export function SmartAIControl(){
 const [state,setState]=useState<State|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function refresh(){try{setState(await studyRpc<State>('admin_smart_ai_state'));setError('');}catch(e){setError(message(e));}}
 useEffect(()=>{void refresh();},[]);
 async function save(){if(!state)return;setBusy(true);try{
  await studyRpc('admin_smart_ai_settings',{active:state.settings.enabled,daily_max:state.settings.daily_budget,inventory_target:state.settings.target});
  for(const p of state.pools) await studyRpc('admin_smart_ai_limits',{pool_key:p.pool,rpm_limit:p.rpm,rpd_limit:p.rpd,tpm_limit:p.tpm});
  await refresh();
 }catch(e){setError(message(e));}finally{setBusy(false);}}
 return <section className="studio-panel"><div className="studio-heading"><div><h2>Smart AI Engine V2</h2>
  <p>Demand-based refill, independent review and conservative project budgets. No API keys are shown.</p></div>
  <button className="button outline" onClick={()=>void refresh()} disabled={busy}>Refresh</button></div>
  {error&&<p className="inline-error" role="alert">{error}</p>}
  {!state?<p>Load the V2 migration to see quota and queue status.</p>:<>
  <div className="journey-metrics">{[['Jobs today',state.today.jobs],['Requested',state.today.requested],['Approved',state.today.accepted],['Failed',state.today.failed]].map(([label,value])=><div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
  <form onSubmit={e=>{e.preventDefault();void save();}}>
   <label className="studio-toggle"><input type="checkbox" checked={state.settings.enabled} onChange={e=>setState({...state,settings:{...state.settings,enabled:e.target.checked}})}/>Enable automatic practice refill</label>
   <div className="studio-fields"><label>Daily requested-question cap<input type="number" min={0} max={200} required value={state.settings.daily_budget} onChange={e=>setState({...state,settings:{...state.settings,daily_budget:Number(e.target.value)}})}/></label>
   <label>Eligible inventory target<input type="number" min={60} max={200} required value={state.settings.target} onChange={e=>setState({...state,settings:{...state.settings,target:Number(e.target.value)}})}/></label></div>
   <p>Set limits below the verified provider limits. Shared pool is used until separate projects are explicitly confirmed in server configuration. The guard uses at most 80% of configured limits and reserves priority capacity for writing and news.</p>
   {state.pools.map((p,i)=><div key={p.pool} className="studio-preview"><h3>{p.pool==='content'?'API 1 · Content':p.pool==='learning'?'API 2 · Learning and review':'Shared project safety pool'}</h3>
   <p>{p.used} admitted today · {p.throttled} provider rate limits in 24 hours{Date.parse(p.cooldown_until)>Date.now()?' · Cooling down':''}</p>
   <div className="studio-fields">{(['rpm','rpd','tpm'] as const).map(field=><label key={field}>{field.toUpperCase()} ceiling<input type="number" required min={field==='tpm'?1000:1} max={field==='rpm'?10000:field==='rpd'?1000000:100000000} value={p[field]} onChange={e=>setState({...state,pools:state.pools.map((row,j)=>j===i?{...row,[field]:Number(e.target.value)}:row)})}/></label>)}</div></div>)}
   <button className="button primary" disabled={busy}>{busy?'Saving…':'Save generation policy'}</button>
  </form><h3>Recent refill jobs</h3>{state.recent.length===0&&<p>No demand-based jobs yet.</p>}
  {state.recent.map(j=><div className="studio-list-row" key={j.id}><span>Step {j.step} · {j.language==='en'?'English':'Hindi'} · {j.status}</span><small>{j.accepted}/{j.requested} approved{j.error_code?' · '+j.error_code:''}</small></div>)}
  </>}
 </section>;
}
