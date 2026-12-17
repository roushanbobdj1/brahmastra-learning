"""Review candidates for existing lexical flags; never determines approval."""
import argparse, collections, gzip, hashlib, json, unicodedata
from pathlib import Path

def norm(text):
    return ' '.join(''.join(' ' if unicodedata.category(c)[0] in 'PS' else c for c in unicodedata.normalize('NFKC',text).lower()).split())
def compact(r):
    q=r['question'];p=q['prompt'];s=q.get('passage','')
    return dict(id=r['id'],language=r['language'],level_number=r['level_number'],skill=q['skill'],format=q['format'],prompt=p,passage=s,answer=r['solution']['value'],prompt_sha256=hashlib.sha256(p.encode()).hexdigest(),flag=bool(r.get('provenance',{}).get('near_similarity_flag')))
def main():
    parser=argparse.ArgumentParser();parser.add_argument('english',type=Path);parser.add_argument('hindi',type=Path);parser.add_argument('output',type=Path);a=parser.parse_args()
    rows=[]
    for f in (a.english,a.hindi):
        with f.open(encoding='utf8') as source:
            rows.extend(compact(json.loads(l)) for l in source if l.strip())
    assert len(rows)==62000
    groups=collections.defaultdict(list)
    for r in rows:
        r['tokens']=set(norm(r['prompt']+' '+r['passage']).split())
        groups[(r['language'],r['skill'],r['format'])].append(r)
    out=[];counts=collections.Counter()
    for r in rows:
        if not r['flag']:continue
        def rank(c):
            x,y=r['tokens'],c['tokens']; score=len(x&y)/max(1,len(x|y))
            return (score, c['answer']==r['answer'], c['level_number']==r['level_number'])
        candidates=[c for c in groups[(r['language'],r['skill'],r['format'])] if c['id']!=r['id']]
        closest=max(candidates,key=rank) if candidates else None
        def export(c):
            return {k:v for k,v in c.items() if k not in ('tokens','flag')}
        result={'question':export(r),'closest_same_skill_format':export(closest) if closest else None,'token_jaccard':round(rank(closest)[0],4) if closest else None,'same_answer':r['answer']==closest['answer'] if closest else None,'same_level':r['level_number']==closest['level_number'] if closest else None,'review_status':'pending_editorial_review'}
        out.append(result);counts[r['language']]+=1
    assert counts=={'en':19,'hi':293},counts
    a.output.write_bytes(gzip.compress(''.join(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n' for x in out).encode(),mtime=0))
    print(json.dumps({'flags':dict(counts),'with_comparison':sum(x['closest_same_skill_format'] is not None for x in out),'same_answer_high_overlap':sum(x['same_answer'] and x['token_jaccard']>=.85 for x in out),'approved':0}))
if __name__=='__main__':main()
