// Bounded local performance entries. No user IDs, answer text or telemetry upload.
type AnswerMetric='rpc'|'rpc-error'|'feedback';
export function recordAnswerTiming(metric:AnswerMetric,started:number){
  try{
    const name='brahmastra:practice:'+metric;
    performance.clearMeasures(name);
    performance.measure(name,{start:started,end:performance.now()});
  }catch{/* Diagnostics must never block answering. */}
}
