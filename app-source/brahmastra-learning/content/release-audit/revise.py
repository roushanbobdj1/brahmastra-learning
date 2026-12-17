"""Propose explicit vocabulary prompt amendments; never import/publish."""
import argparse,json,pathlib as P,re
from audit import load_bank,screen,norm,digest

# Contexts authored separately from the rule-composed drafts. Keys are level
# numbers, but the resulting patch is pinned to the original ID and prompt hash.
HINDI={
6:'बच्चे ने घायल चिड़िया की देखभाल की। इस व्यवहार के लिए “दयालुता” शब्द का कौन-सा अर्थ उपयुक्त है?',
7:'जीत की खबर सुनकर परिवार आनंद से भर गया। इस वाक्य में “आनंद” का अर्थ क्या है?',
8:'पुरस्कार मिलने पर भी उसने नम्रता से सबका धन्यवाद किया। “नम्रता” का अर्थ चुनें।',
9:'उसने चतुराई से उलझी रस्सी की गाँठ खोल ली। “चतुराई” का अर्थ चुनें।',
21:'“नायक” का सही लिंग-संबंध किस विकल्प में बताया गया है?',
22:'“देव” के सही लिंग-संबंध वाला विकल्प चुनिए।',
23:'“पुत्र” किस शब्द से लिंग-परिवर्तन द्वारा जुड़ा है? सही संबंध चुनें।',
24:'“बकरा” के लिंग-परिवर्तन का सही संबंध क्या है?',
25:'“नर्तक” का लिंग-संबंध बताने वाला सही विकल्प चुनें।',
411:'प्रबंधक ने कर्मचारियों को नई समय-सारिणी के बारे में ज्ञापन भेजा। यहाँ “ज्ञापन” का अर्थ क्या है?',
412:'अधिकारी ने विद्यालय जाकर भवन का निरीक्षण किया। “निरीक्षण” का अर्थ क्या है?',
413:'अस्पष्ट निर्देश मिलने पर कर्मचारी ने स्पष्टीकरण माँगा। “स्पष्टीकरण” का अर्थ क्या है?',
414:'प्रशिक्षण पूरा करने के बाद रिया को प्रमाणपत्र मिला। “प्रमाणपत्र” का अर्थ चुनें।',
415:'सचिव ने बैठक के बाद कार्यवृत्त तैयार किया। “कार्यवृत्त” का अर्थ क्या है?',
416:'कार्यालय ने भेजे गए पत्र की प्राप्ति की सूचना दी। “प्राप्ति” का अर्थ क्या है?',
417:'समिति ने तीन विभागों के लिए बजट का आवंटन किया। “आवंटन” का अर्थ चुनें।',
418:'अभ्यर्थी ने परीक्षा के लिए आवेदन और आवश्यक दस्तावेज जमा किए। “अभ्यर्थी” कौन है?',
419:'विभाग ने भर्ती की अधिसूचना अपनी वेबसाइट पर जारी की। “अधिसूचना” का अर्थ क्या है?',
420:'प्रशिक्षण के अंत में शिक्षार्थियों के प्रदर्शन का मूल्यांकन हुआ। “मूल्यांकन” का अर्थ क्या है?',
431:'अंतिम मुकाबले में हमारी टीम की हार हुई। यहाँ “हार” का अर्थ क्या है?',
432:'धनुर्धर ने लक्ष्य की ओर तीर छोड़ा। यहाँ “तीर” का अर्थ क्या है?',
433:'उसकी ईमानदारी उसका सबसे अच्छा गुण है। यहाँ “गुण” का अर्थ क्या है?',
434:'कड़ी मेहनत का फल परीक्षा में मिला। यहाँ “फल” का अर्थ क्या है?',
435:'माली ने फूल के प्रत्येक दल को ध्यान से देखा। वनस्पति के इस संदर्भ में “दल” का अर्थ क्या है?',
436:'मीरा ने कहा, “आज सोमवार है और कल मैं पुस्तक लौटाऊँगी।” यहाँ “कल” से कौन-सा अर्थ निकलता है?',
437:'शिक्षक के प्रश्न का उत्तर सीमा ने दिया। यहाँ “उत्तर” का अर्थ क्या है?',
438:'उसने गन्ने का रस गिलास में डाला। यहाँ “रस” का अर्थ क्या है?',
439:'शरद ऋतु में वृक्ष का एक सूखा पत्र नीचे गिरा। यहाँ “पत्र” का अर्थ क्या है?',
440:'थकान के कारण यात्री जल्दी सोना चाहता था। यहाँ “सोना” का अर्थ क्या है?',
481:'बुरी खबर मिलने के बाद उसके चेहरे पर विषाद छा गया। “विषाद” का अर्थ क्या है?',
482:'अपने विद्यालय की उपलब्धि पर छात्रों ने गौरव अनुभव किया। “गौरव” का अर्थ क्या है?',
483:'तेज गर्जना सुनकर बच्चे के मन में भय उत्पन्न हुआ। “भय” का अर्थ क्या है?',
484:'उसकी अभिलाषा थी कि वह एक दिन चित्रकार बने। “अभिलाषा” का अर्थ क्या है?',
485:'टीम ने खराब पंप की समस्या पर विचार किया। “समस्या” का अर्थ क्या है?',
486:'मित्र की मृत्यु के समाचार से परिवार में शोक फैल गया। “शोक” का अर्थ क्या है?',
487:'दादी अपने पोते से बहुत स्नेह करती थीं। “स्नेह” का अर्थ क्या है?',
488:'अनोखा प्राकृतिक दृश्य देखकर पर्यटक विस्मय से भर गए। “विस्मय” का अर्थ क्या है?',
489:'उसने प्रतिदिन पढ़ने का संकल्प लिया। “संकल्प” का अर्थ क्या है?',
490:'इंजीनियर ने मशीन की खराबी का समाधान खोज लिया। “समाधान” का अर्थ क्या है?',
}

# Explicit contexts authored for the rest of the flagged words. Literature
# questions already have a source sentence, so retain that sentence but
# remove both the definition and its explanatory answer.
EXTRA={int(line.split('\t',1)[0]):line.split('\t',1)[1] for line in P.Path(__file__).with_name('remaining-contexts.tsv').read_text().splitlines()}
LITERATURE=set(range(306,311))|set(range(316,321))|set(range(326,331))|set(range(336,341))|set(range(345,349))|set(range(354,357))|set(range(365,369))
KEY_REVIEW={102,105,114,124,129,135,137,141,143,158,162,164,170,172,173,175,177,179,180,284,286,290,307,309,330,336}
def proposals(root):
    rows,lessons,hashes=load_bank(root)
    _,flags=screen(rows,lessons,hashes)
    flagged={r['id'] for r in flags if r['kind']=='vocabulary_answer_visible'}
    seen={(r['language'],norm(r['question']['prompt']+' '+r['question'].get('passage',''))):r['id'] for r in rows}
    changes=[]
    for r in rows:
        if r['id'] not in flagged: continue
        q=r['question'];before=q['prompt'];v=r['solution']['value'];lang=r['language'];level=r['level_number']
        if lang=='en':
            assert ' The grammar example for this level is ' in before
            after=before.split(' The grammar example for this level is ')[0]
        elif level in HINDI: after=HINDI[level]
        elif level in EXTRA: after=EXTRA[level]
        elif level in LITERATURE:
            example=before.split('व्याकरण का उदाहरण: ',1)[1].split(' की सही व्याख्या है ',1)[0]
            assert example.startswith('“') and example.endswith('”')
            after=example+' इस उदाहरण की सबसे सटीक काव्य-व्याख्या चुनें।'
        else: raise AssertionError(f'Unaddressed visible answer: {r["id"]}')
        assert 12<=len(after)<=1000 and (' '+norm(v)+' ') not in (' '+norm(after)+' ')
        key=(lang,norm(after+' '+q.get('passage','')))
        assert key not in seen,(r['id'],seen.get(key))
        seen[key]=r['id']
        changes.append({'id':r['id'],'language':lang,'level_number':level,'format':'vocabulary','original_prompt_sha256':digest(before.encode()),'original_prompt':before,'proposed_prompt':after,'reason':'Remove explicit answer disclosure; preserve the existing answer/options for independent review.','reviewed':False,**({'review_warning':'Potentially imprecise or ambiguous existing key/options; subject editor must confirm or replace before import.'} if lang=='hi' and level in KEY_REVIEW else {})})
    assert len(changes)==len(flagged)==20+len(HINDI)+len(EXTRA)+len(LITERATURE)
    return sorted(changes,key=lambda r:(r['language'],r['level_number']))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('root',type=P.Path);p.add_argument('--output',type=P.Path,required=True);args=p.parse_args()
    result=proposals(args.root.resolve())
    args.output.write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in result))
    print(json.dumps({'proposed_amendments':len(result),'english':sum(r['language']=='en' for r in result),'hindi':sum(r['language']=='hi' for r in result),'approved':0,'published':0}))
