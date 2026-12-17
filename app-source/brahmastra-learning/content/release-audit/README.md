# Release audit — immutable coverage bank, 18 December 2026

Read-only independent automated screening of the main branch's 10,150 actual drafts: 9,970 compressed coverage records plus 180 individually authored English questions reconstructed from the original source. The draft PR #83 (50 additional questions) is outside this baseline. No production changes, no new review flags, no question imports.

## Results

- 44 SHA-256 comparisons passed (raw and gzip for 20 shards and 2 lesson snapshots).
- 10,150 distinct IDs and normalized language/prompt keys; no flagged structural, answer-membership, or curriculum-scope mismatch.
- All 500 levels have each language represented, but only English levels 1–3 have enough exact-format draft inventory for three full 20-question attempts. The other 997 language/level cells cannot supply even one full attempt.
- Both languages have 10 missing checkpoint topic slots each (level 100); draft counts are not learner-ready counts.
- 226 vocabulary prompts include their own answer (20 English, 206 Hindi). Some could be intended scaffolding; inspect these rather than marking them valid.
- 42,451 lexical pair comparisons by language, topic and format; 1,123 pairs at token-set Jaccard >= 0.85 (42 English, 1,081 Hindi). Shared instruction text can inflate the score. These are candidates, not confirmed semantic duplicates. All pairs are reproducibly emitted by the audit script.
- 704 distinct IDs are directly reported in the flag queue (for a near pair, the second ID is the flagged ID and the first is in detail). This is not the union of both sides of every pair.
- 226 targeted vocabulary prompt amendments (20 English and 206 Hindi) remove the visible answer while keeping the existing key and options. They are **proposal records**, pinned to original prompt hashes, not silent bank overwrites. Checked exact normalized duplicates against all baseline prompts and other proposals; no collisions or exact answer text in the proposed prompt. A separate teacher/editor must review meaning, distractor quality, lesson stage and alternate answers before any import. All identified answer-visible items have proposed prompt fixes. 26 Hindi item keys/options are flagged for separate subject-editor clarification. No item is approved.
- A reproducible similarity queue lists all 1,123 pairs, 202 high priority (same normalized answer) and 921 standard priority (different answer). Neither priority proves duplication or distinctness. Every disposition remains pending.
- Current reviewed/published approvals from this audit: 0. Automated checks are not editorial review.

## Reproduce
From the application directory:
```sh
python3 content/release-audit/audit.py . --issues /tmp/practice-review-queue.jsonl
python3 content/release-audit/revise.py . --output /tmp/patch-proposals.jsonl
diff -u content/release-audit/amendments.jsonl /tmp/patch-proposals.jsonl
python3 content/release-audit/triage.py . --output /tmp/similarity-review.tsv
diff -u content/release-audit/similarity-review.tsv /tmp/similarity-review.tsv
```
The report retains a fixed baseline. Run the audit again when snapshots are changed; review queue IDs and prompt hashes before accepting any patch. Do not use lexical scores or a successful structural test to set reviewed=true.

## Retry history
New forward-only migration updates begin_level selection to prefer never-seen items per language/format, then least-recently seen items if that quota has exhausted unseen supply, with existing weak-topic ranking and randomness as tie-breakers. Existing attempts, release gate, 20-item mix and snapshot grading are unchanged. Test fixtures can seed three complete attempts; an added test fails three level-2 attempts, checks 60 distinct questions, then verifies the fourth uses the oldest set and advances only after passing. A subsequent forward-only capacity migration enforces three complete attempts for regular levels, four for revision and five for mastery per language, totaling 62,200 reviewed questions across the first 500 levels. The worker requests the same exact-format deficits. The migration refuses to run unless release and generation are paused, and invalidates prior ready flags only if their reviewed quotas are insufficient; learner records and historical dates are retained. Synthetic tests verify 2/3/4-attempt under-capacity banks fail the corresponding gate; the mathematical total is 62,200. This does not create or certify those questions.

## Blocking items
Full independent bilingual review and difficulty calibration; 52,050 questions remaining toward the 62,200 target before counting the separate 50 PR #83 drafts; semantic review; additional format/checkpoint capacity; live authenticated 100-account workload in an isolated environment; verified release sign-off. Existing isolated database results are not live test results. Full repository clone authentication unavailable locally; CI is required for database and build tests. Both production gates remain disabled; nothing in this change changes either gate.
