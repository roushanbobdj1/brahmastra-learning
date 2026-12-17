# Phase 2 manual drafts — partial delivery, not ready for release

## Baseline (read-only production audit, 18 Dec 2026 IST)
Main at `75bfbb1100d1f361402b1ccf967dfe891eecbe19`; PR #81 and #82 merged. #81 implemented the gated level path; #82 added coverage drafts. Production project matched the repository. No write, migration, API invocation, generator or publication performed.

| Inventory | English | Hindi | Total |
|---|---:|---:|---:|
| Existing private unreviewed bank | 5150 | 5000 | 10150 |
| Existing level assignments | 5150 | 5000 | 10150 |
| Existing SQL shape failures | 0 | 0 | 0 |
| Existing exact normalized duplicates (within language) | 0 | 0 | 0 |
| Existing reviewed | 0 | 0 | 0 |
| Existing published | 0 | 0 | 0 |
| New individually written drafts in this PR | 25 | 25 | 50 |
| New rejected | 0 | 0 | 0 |
| New independently reviewed/validated | 0 | 0 | 0 |
| New published / uploaded to production | 0 | 0 | 0 |
| Remaining Phase 2 after this PR | 12950 | 13025 | 25975 |

Production catalog: 500 levels, 0 ready. Both `enabled` and `generation_enabled` were false. Generation job counters generated/rejected/reviewed/published all zero. English L1–3 have 60 each; remaining 497 English and all 500 Hindi have 10 each. The exact-format capacity of the old unreviewed drafts is three complete attempts for English L1–3 and zero for all others. This is inventory capacity, not availability to learners. The older legacy practice table had no rows at this snapshot; it is separate from the new bank.

## Owner-confirmed target unchanged
450 normal, 45 revision and 5 mastery levels per language; mastery overrides revision. English L1–3 add zero. Normal adds 25, revision 35, mastery 45. Target 12,975 English + 13,050 Hindi = 26,025. Fully completing Phase 2 yields 36,175 total drafts, with normal levels (except English L1–3) at 35; revision 45; mastery 55. The requested 3 disjoint 20-question normal attempts need 60, and the owner confirmed the shortfall should be filled in the next phase rather than changing this target. For a 62,200 final bank (60 normal, 80 revision, 100 mastery) the next phase adds another 26,025.

Exact 20-question quotas in order: 4 MCQ, 3 fill, 2 find mistake, 2 correction, 2 arrangement, 2 vocabulary, 1 matching, 1 transformation, 2 reading, 1 creation. Final 3-attempt normal capacity requires each quota times 3. Our 25-question slice has counts [5,4,3,3,2,2,1,2,2,1]; with the previous one of each type it gives 35 drafts and one disjoint complete attempt, with 25 further needed by format [6,4,2,2,3,3,1,0,3,1]. Revision/mastery editorial allocation must cover the declared prior topic scope, not just a single topic.

## Actual authored content
`authored.tsv` contains 25 English Level 4 (Common and proper nouns, correct plausible errors and explain choice) and 25 Hindi Level 1 (संज्ञा: व्यक्तिवाचक और जातिवाचक, familiar Class 5 examples). Each record has a specific prompt, answer/options, explanation, grammar rule and usage, steps, 2 additional examples, common mistake, trick, note, and passage where relevant. The Python script only serializes and checks these explicitly authored items; it does not generate new questions or invoke an AI API. Snapshot has `reviewed:false`; difficulty is a curriculum metadata label, not independently calibrated. Sentence creation/transformation is constrained to specified answers, not free writing.

## Actual checks
From this directory run `python check.py`.
- 50/50 local metadata, stage/skill, structure, answer/required-feedback-field checks.
- 50 distinct normalized draft prompts; 50 correct and 50 incorrect local reference-grading checks.
- Same-language token-set Jaccard: 600 pair comparisons between new prompts + passages, zero >= 0.65; maximum 0.4761904762. This is a lexical heuristic, not semantic equivalence testing.
- SHA256 of serialized JSONL: `4e25d19a98ba2852c00688e6bd78591ad2306bf4cb62eb32712d016f7598c5e4`.
- Existing target-level examples were inspected (20 records), but complete old-new exact and semantic duplicate checks remain pending.
- Production SQL shape/grader and aggregate old-new exact prompt check attempts timed out (connection terminated); do not report them as PASS. No writes attempted.
- Full repo clone failed due to SSL certificate verification; no full application build, isolated Postgres integration or E2E tests ran for this partial change. Prior PR #81/#82 results are historical, not results of this PR.

## Release blockers
Main's `begin_level` selection prioritizes items absent from the immediately previous attempt, not the entire attempt history. This can repeat first-attempt questions on the third attempt despite unseen inventory. A future reviewed code change should rank never-seen questions before seen and then least-recently used per format/language, preserve exact quota and existing attempts/learner data, and test three+ attempts without repeats until exhaustion. Current publish RPC enforces two attempts (2 × each quota), not the desired three for normal levels; raise the threshold only with tested code and sufficient reviewed supply. No runtime code is changed in this PR.
 
Do not merge as a completed Phase 2. Remaining 25,975 individually authored drafts, cross-bank exact/semantic screening, checkpoint coverage, per-item difficulty and bilingual independent editorial review, real grader validation/retry tests and explicit release approval are pending. No Gemini, no production generator, no draft import, no learner activation; both gates must remain disabled. Existing content and learner data are untouched.

## Follow-up review (18 Dec 2026 IST)
The original snapshot hash and lexical figures above describe the initial commit. See [editorial-review.md](editorial-review.md) for the updated snapshot, 18 draft corrections, additional grading checks, and outstanding production and review gates. All 50 remain unapproved and unpublished.
