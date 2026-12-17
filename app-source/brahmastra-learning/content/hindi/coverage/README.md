# हिंदी — पहला 500-Level coverage batch (draft)

प्रत्येक Level 1–500 में 10 नए हिंदी प्रश्न हैं। प्रत्येक Level में MCQ,
रिक्त स्थान, त्रुटि पहचान, वाक्य सुधार, क्रम, शब्दावली, मिलान, रूपांतरण,
गद्यांश और सीमित वाक्य-निर्माण का एक-एक प्रश्न है।

| स्थिति | संख्या |
|---|---:|
| नए draft प्रश्न | 5,000 |
| Level covered | 500 |
| Level notes/lessons | 500 |
| पूर्ण 31,100 के लिए शेष | 26,100 |
| स्वतंत्र editorial review | 0 |
| learner-published | 0 |

पहले के English bank के 5,150 प्रश्न यथावत हैं। इस batch में Gemini या
production worker का इस्तेमाल नहीं हुआ। Hindi curriculum का सही SQL
topic, stage और checkpoint scope पढ़कर अलग-अलग नियम, मूल उदाहरण,
शब्द-सूचियाँ, और रोजमर्रा/व्यावसायिक प्रसंगों से draft बनाए गए हैं।
वर्ण/संधि, समास, उपसर्ग-प्रत्यय, वाच्य, मुहावरे, पर्याय, अलंकार-रस,
तत्सम-तद्भव-देशज और प्रतिस्पर्धी/औपचारिक हिंदी शामिल हैं।

हर रिकॉर्ड में उत्तर, कारण, नियम, प्रयोग, हल करने का तरीका, नोट,
दो उदाहरण, सामान्य गलती तथा आसान तरीका मौजूद है। शैक्षिक संरचना
curriculum पर आधारित है; व्यक्तिगत प्रश्न की कठिनाई का स्वतंत्र
calibration अभी नहीं हुआ। साहित्य और संधि/समास जैसे विषयों में
वैकल्पिक मान्य व्याख्या, वर्तनी, शाब्दिक अर्थ और विकल्पों की बारीक
समीक्षा अनिवार्य है। नियम-आधारित draft में एक शब्द या प्रसंग भिन्न
प्रश्न-प्रकार में फिर आ सकता है; इसे validated semantic uniqueness
न समझें।

## वास्तविक snapshot और परीक्षण

`drafts/` के दस compressed JSONL files में सभी question–solution records
हैं। `manifest.json` में count और hash और `level-lessons.json.gz` में
500 level notes हैं। App directory से:

```sh
node content/hindi/coverage/build.mjs /tmp/hindi-coverage
node content/hindi/coverage/check.mjs
node content/hindi/coverage/snapshot.mjs --check
```

Actual local isolated PGlite results:

- 5,000 / 5,000 SQL question shape checks passed.
- 5,000 / 5,000 curriculum scope checks passed; 500 lesson stages matched.
- 5,000 distinct normalized SQL prompts.
- 10,000 correct/incorrect grading checks passed.
- 111 candidate attempts rejected and replaced: 43 normalized duplicates,
  18 repeated operation keys, 0 near-exact content-core flags (within
  topic/format), 50 invalid constructions.
- Snapshot round-trip verification checks generated content and recorded files.
- No independent editorial approval: 0.
- No production publication: 0.

Similarity screening distinguishes substantive lexical changes from shared
instruction wording. Exact normalized text is checked globally, construction
keys by topic/format, and Jaccard similarity on the grammatical content
core within topic/format. These are preliminary checks, not a full semantic
similarity assessment. All rows are unreviewed. Do not bulk-approve.

10 questions per level are not a complete 20-question attempt, and mastery
checkpoint scope will need additional items. Sentence production and
transformation use constrained responses because the current grader cannot
evaluate arbitrary original sentences. Both feature and generation gates stay
off. No live database import, learner activation or production load test is
included in the content-only batch.
