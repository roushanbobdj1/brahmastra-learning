# Editorial review checkpoint (18 December 2026)

None of these files implies independent review, production approval, or publication. The original draft snapshots remain immutable. The selected inventory contains 31,000 EN and 31,000 HI items, plus 190 reserves outside the selected release.

- `vocabulary-proposals.jsonl.gz`: 612 candidate prompt repairs (182 EN, 430 HI) covering every selected vocabulary answer-visible flag. Two also propose distractor changes. Verify the actual word sense, single correct answer, natural wording, explanatory feedback and difficulty. One known warning concerns a noun-versus-verb phrase key. The context change can make old feedback examples unsuitable; approve the complete item, not just the new prompt.
- `similarity-comparisons.jsonl.gz`: 312 existing flagged records (19 EN, 293 HI), each compared with the maximum word-set Jaccard score within the selected language/skill/format. 133 comparisons have the same answer and >=85% word overlap, including four identical token-set pairs. This prioritizes review but does not detect every duplicate or establish semantic equivalence.
- `replacement-proposals.jsonl`: 14 authored candidate replacements (12 reordered exercises and two Hindi Level 1 defects), preserving language, level, skill and format while changing the task. The original source is pinned by content hash.
- `report.json`: counts, no approvals or publication.

Reproduce and dry-run in the app directory:

```sh
mkdir -p /tmp/practice-review
node content/practice-phase3/editorial/export-selected.mjs /tmp/practice-review
python3 content/practice-phase3/editorial/propose-vocabulary.py /tmp/practice-review/en-selected.jsonl /tmp/practice-review/hi-selected.jsonl content/release-audit/amendments.jsonl /tmp/practice-review
python3 content/practice-phase3/editorial/compare-similarity.py /tmp/practice-review/en-selected.jsonl /tmp/practice-review/hi-selected.jsonl /tmp/practice-review/similarity-comparisons.jsonl.gz
for lang in en hi; do
  node content/practice-phase3/sql-check.mjs "$lang" "/tmp/practice-review/$lang-issues.jsonl" /tmp/practice-review/vocabulary-proposals.jsonl content/practice-phase3/editorial/replacement-proposals.jsonl
done
```

Editorial release conditions:
1. Inspect every selected record's question, answer, accepted variants, source skill, difficulty, examples and feedback; confirm independent semantic accuracy and a unique unambiguous answer, natural Hindi/English, and no answer leakage.
2. Perform meaningful duplicate review; retain just one of essentially equivalent exercises, and replace the others within their original language/level/skill/format. Compare beyond the flagged subset. These 14 replacements are candidate work, not approval.
3. Record each disposition and explicit reviewer identity/method, timestamp, final content hash and distinct semantic key; reject or revise any failed item. Do not generate these from SQL assertions or attach them retroactively to unreviewed contents.
4. Validate reviewed final items with the original SQL shape/scope/grading/uniqueness checks, confirm every one of 1,000 language/level target cells is complete with the required formats/topics, and perform the production preflight in RELEASE.md. The private staging area must not be exposed to learners. Keep all release switches disabled until quality review and readiness are complete.

A machine-passing candidate is not an independently approved question. The two existing proposal sets and comparisons aid editorial work; they neither guarantee coverage of all semantic issues nor replace individual review.

## Offline review (no AI API)

Run the packet builder after exporting the inventory as above:

```sh
python3 content/practice-phase3/editorial/review-packets.py build \
  --en /tmp/practice-review/en-selected.jsonl --hi /tmp/practice-review/hi-selected.jsonl \
  --vocabulary content/practice-phase3/editorial/vocabulary-proposals.jsonl.gz \
  --replacements content/practice-phase3/editorial/replacement-proposals.jsonl \
  --comparisons content/practice-phase3/editorial/similarity-comparisons.jsonl.gz \
  --out /tmp/practice-review/packets
```

The 62,000 rows are broken into 5,814 packets of up to twelve questions, grouped by priority, language and level. 982 unique priority records have explicit review flags; all other records still require editorial review. The 40 same-skill/format source-core pairs include 80 items with repeated underlying source content; the queue is an indicator, not proof of sameness. Comparison context is included in packets. Candidate replacements retain the original identity, format, skill and level. Dry-run SQL checks passed with all 14 full replacements, including baseline Hindi MCQ answer disclosure and an incorrect literal definition of तारा. Such defects were not all caught by the initial lexical flags.

For every item, solve the problem yourself before checking the supplied solution. Inspect the full question, grade variants, teaching feedback and distinct examples, compare flagged peers and the rest of the level and relevant prior levels. Record an actual decision (approve, revise, reject) and evidence. Decision schema: id, batch_id, content_sha256, reviewer, method, independentAnswer, rationale, status, semanticKey, flagDisposition (required for approving flagged items), and explicit boolean checks answerCorrect, unambiguous, formatCorrect, levelAppropriate, feedbackCorrect, original, scopeCorrect, naturalLanguage, noAnswerLeak. Use a genuine reviewer identity and method; do not synthesize approvals from the manifest. Semantic keys must describe the actual linguistic operation, not the question ID or superficial scenario. If the content changes, rebuild the packet and review the new content hash.

```sh
python3 content/practice-phase3/editorial/review-packets.py verify \
 --manifest /tmp/practice-review/packets/manifest.jsonl --decisions /tmp/practice-review/decisions.jsonl
```

This command rejects incomplete decision sets, stale hashes, duplicate semantic keys, missing evidence and failed checks. It performs no DB changes and cannot prove a reviewer actually performed an honest independent semantic review. Both release gates remain disabled until review is complete.
