// Phase 1: deterministic plan projection; persistent plan versions are a later migration.
export function projectStudy(ordered, progress, target, duration, started, today) {
  const byId=new Map();
  for (const p of progress) if(p.completed_day<=today && (!byId.has(p.lesson_id)||p.completed_day<byId.get(p.lesson_id))) byId.set(p.lesson_id,p.completed_day);
  const batches=[]; let items=[], minutes=0;
  for(const lesson of ordered) {
    if(items.length && minutes+lesson.minutes>target && minutes>=target*.75) { batches.push({items,minutes}); items=[]; minutes=0; }
    items.push(lesson); minutes+=lesson.minutes;
    if(minutes>=target){batches.push({items,minutes});items=[];minutes=0;}
  }
  if(items.length)batches.push({items,minutes});
  const days=new Set(); let current;
  for(const batch of batches) {
    if(!batch.items.every(l=>byId.has(l.id))){current=batch;break;}
    const finished=batch.items.map(l=>byId.get(l.id)).sort().at(-1);
    if(finished>=started)days.add(finished);
  }
  const completedDays=Math.min(duration,days.size);
  const completedToday=days.has(today);
  const todayMinutes=ordered.filter(l=>byId.get(l.id)===today).reduce((n,l)=>n+l.minutes,0);
  let streak=0, date=new Date(today+'T00:00:00Z');
  if(!days.has(today))date.setUTCDate(date.getUTCDate()-1);
  while(days.has(date.toISOString().slice(0,10))){streak++;date.setUTCDate(date.getUTCDate()-1);}
  return {completedDays,remaining:Math.max(0,duration-completedDays),percent:Math.round(100*completedDays/Math.max(1,duration)),todayMinutes,streak,completedToday,current, next:completedToday||completedDays>=duration?undefined:current?.items.find(l=>!byId.has(l.id)),days};
}
