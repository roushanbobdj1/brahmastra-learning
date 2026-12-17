# Second-pass editorial review (AI-assisted, not publication approval)

Reviewed the 50 explicitly authored questions in PR #83 (25 English L4, 25 Hindi L1), independently of the draft generator, against their keys, choices, explanations, examples, lesson scope, and constrained-response instructions. This is a separate AI editorial pass, not a certified teacher review or empirical difficulty calibration. All records remain reviewed=false and unpublished.

## Findings by question ordinal
| Language | Items | Finding / action |
|---|---|---|
| English | 01, 02, 12 | Clarified category/name and false-statement instructions. |
| English | 07 | Classification is not a capitalization exercise; accept case variants; corrected misleading lake/destination feedback. |
| English | 09 | Explicitly require the title's printed capitalization. |
| English | 17 | Specify initial phrase to eliminate word-order ambiguity. |
| English | 20 | Distinguish a class of celestial bodies from one named planet. |
| English | 25 | Explicitly constrain the expected sentence; not free writing. |
| English | 03–06, 08, 10–11, 13–16, 18–19, 21–24 | No additional answer-key error found on this pass; still provisional. |
| Hindi | 05 | Clarify physical object vs action without claiming action nouns cannot be nouns. |
| Hindi | 07, 10–11, 13 | Clarify exact category or correction to select. |
| Hindi | 14 | Replace generic animal/object contrast with actual व्यक्तिवाचक/जातिवाचक classification. |
| Hindi | 15–16 | Clarify the sole intended replacement and required initial/final phrase. |
| Hindi | 21–22 | Explicitly preserve the remaining sentence and punctuation. |
| Hindi | 01–04, 06, 08–09, 12, 17–20, 23–25 | No additional answer-key error found on this pass; still provisional. |

18 of 50 questions amended; 32 without edits on this pass. Checked all 50 prompts and feedback. Remaining limitations: distractors in several beginner items are intentionally easy and require teacher calibration; exact Hindi inputs need a device/keyboard usability check; unrestricted writing is not assessed; lexical similarity is not semantic review; no review of the 10,150 existing production drafts completed here.

## Verification of amended snapshot
- python check.py: 50 structural/metadata checks, 100 correct/incorrect reference-grade cases, 4 additional capitalization cases pass.
- 50 distinct normalized prompts; 600 same-language lexical pairs, maximum Jaccard 0.636364, zero >= 0.65.
- Snapshot SHA-256: 37047fa282cfd23d33f09effae424e170c4b838b9768ec06a883a049044b282d.
- Production database introspection timed out; no release, import, production grader verification or authenticated HTTP workload completed.

## Release gate and 100-account test
Do not change either release flag, import test fixtures into learner banks, or treat the earlier isolated PostgreSQL run as live evidence. Finish the full bank and review against the original staged plan. Before a live test, provision a dedicated, isolated pilot/staging environment or explicit allowlisted test accounts with approved content and a cleanup strategy. Do not use genuine student accounts or expose unreviewed questions.

Exercise 100 distinct authenticated test accounts via real HTTP: overview, begin, answer all 20, fail at 16/20 with unequal bilingual scores, retry (no repeat), pass with 8/10 per language, then begin the next level; verify resume, immutable answers, ownership isolation, no solution leakage, no progression errors, and exact format quotas. Include English-only, Hindi-only, and Both, checkpoint samples, third attempt and retry-history coverage. Record HTTP errors, successful accounts, actual per-operation p50/p95/max, grading and progression mismatches, account cleanup, and tested deployment/bank hashes. Agree acceptable latency before release. Require zero correctness/security errors and 100 completed journeys; no claims of pass absent actual evidence. A real student learning pilot, if required rather than test-account load, requires organizer recruitment and consent.

The prior 100-logical-student database workload is useful isolated evidence only. Re-run full regression and build before public enablement. Owner confirmation after all blockers pass.
