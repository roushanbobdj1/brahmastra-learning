// Shared deterministic guard; independent editorial review is a separate step.
export const formats = ['mcq','fill','find_mistake','correction','arrangement','vocabulary','matching','transformation','reading','sentence_creation'] as const;
export function normalizePrompt(value:string) {
  return value.normalize('NFKC').toLocaleLowerCase().replace(/[0-9०-९]+/gu,'#').replace(/[\p{P}\p{S}\s]+/gu,' ').trim();
}
// Token similarity is a conservative additional filter. A reviewer must also
// compare the semantic operation, premise and answer, including name changes.
export function similarity(a:string,b:string) {
  const A=new Set(normalizePrompt(a).split(' ')),B=new Set(normalizePrompt(b).split(' '));
  return [...A].filter(t=>B.has(t)).length/new Set([...A,...B]).size;
}
export function filterVerdicts(drafts:any[], verdicts:any[], examples:any[]) {
  const accepted:{prompt:string;semanticKey:string}[]=[];
  return drafts.map((d,i)=>{
    const v=verdicts.find(x=>x?.index===i);
    const key=typeof v?.semanticKey==='string'?normalizePrompt(v.semanticKey):'';
    const prompt=typeof d?.question?.prompt==='string'?d.question.prompt+' '+(d.question.passage??''):'';
    const duplicate=[...examples.map(e=>({prompt:String(e.prompt??''),semanticKey:String(e.semantic_key??'')})),...accepted]
      .some(e=> (key&&similarity(key,e.semanticKey)>0.85)||(prompt&&similarity(prompt,e.prompt)>0.88));
    const approved=v?.approved===true && v?.answerCorrect===true && v?.unambiguous===true &&
      v?.formatCorrect===true && v?.levelAppropriate===true && v?.feedbackCorrect===true &&
      v?.original===true && v?.scopeCorrect===true && key.length>=15 && key.length<=280 && !duplicate;
    if(approved) accepted.push({prompt,semanticKey:key});
    return {index:i,approved,semanticKey:key};
  });
}
