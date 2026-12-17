# Editorial review checkpoint (18 December 2026)

None of these files implies independent review, production approval, or publication. The original draft snapshots remain immutable. The selected inventory contains 31,000 EN and 31,000 HI items, plus 190 reserves outside the selected release.

- `vocabulary-proposals.jsonl.gz`: 612 candidate prompt repairs (182 EN, 430 HI) covering every selected vocabulary answer-visible flag. Two also propose distractor changes. Verify the actual word sense, single correct answer, natural wording, explanatory feedback and difficulty. One known warning concerns a noun-versus-verb phrase key. The context change can make old feedback examples unsuitable; approve the complete item, not just the new prompt.
- `similarity-comparisons.jsonl.gz`: 312 existing flagged records (19 EN, 293 HI), each compared with the maximum word-set Jaccard score within the selected language/skill/format. 133 comparisons have the same answer and >=85% word overlap, including four identical token-set pairs. This prioritizes review but does not detect every duplicate or establish semantic equivalence.
- `replacement-proposals.jsonl`: four authored candidate replacements for the latter reordered exercises, preserving language, level, skill and format while changing the task. The original source is pinned by content hash.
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
2. Perform meaningful duplicate review; retain just one of essentially equivalent exercises, and replace the others within their original language/level/skill/format. Compare beyond the flagged subset. Four replacements are candidate work, not approval.
3. Record each disposition and explicit reviewer identity/method, timestamp, final content hash and distinct semantic key; reject or revise any failed item. Do not generate these from SQL assertions or attach them retroactively to unreviewed contents.
4. Validate reviewed final items with the original SQL shape/scope/grading/uniqueness checks, confirm every one of 1,000 language/level target cells is complete with the required formats/topics, and perform the production preflight in RELEASE.md. The private staging area must not be exposed to learners. Keep all release switches disabled until quality review and readiness are complete.

A machine-passing candidate is not an independently approved question. The two existing proposal sets and comparisons aid editorial work; they neither guarantee coverage of all semantic issues nor replace individual review.
