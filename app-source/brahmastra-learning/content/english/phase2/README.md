# English Phase 2 — full draft target, not independently reviewed

Owner approved offline rule-based composition from new authored patterns and distinct contexts. No Gemini, production generator, DB import, learner publication, or runtime changes. The previously authored 25 English Level 4 items in `../../phase2-manual/drafts.jsonl` count toward Phase 2; retain them and all older rows. No additional Hindi content is included here.

| Quantity | Count |
|---|---:|
| Previous English coverage (including 180 Level 1–3) | 5,150 |
| Existing Phase 2 English individually authored | 25 |
| New offline rule-composed Phase 2 English | 12,950 |
| Total Phase 2 English | 12,975 |
| Total English after Phase 2 | 18,125 |
| Independently reviewed / validated / published | 0 / 0 / 0 |

Levels 1–3 unchanged at 60 each. Each of the remaining 447 normal levels adds 25 (35 total), the 45 revision levels add 35 (45 total), and 5 mastery levels add 45 (55 total). English's final 31,100 target requires another 12,975 after this phase per the owner's decision. For now, draft capacity is one complete exact-mix 20-item attempt in 447 normal levels, two in 50 checkpoint levels, three in the first three levels. No learner availability is implied.

The per-level draft quota, all ten formats, difficulty metadata and actual SQL checkpoint topic scope are checked. Three nonrepeating attempts will require the next phase and a tested update to the learner selection/publication logic; current selection excludes the immediately preceding attempt only.

## Reproduction (from application root)
```sh
node content/english/phase2/build.mjs /tmp/english-phase2
node content/english/phase2/check.mjs /tmp/english-phase2
node content/english/phase2/snapshot.mjs /tmp/english-phase2 content/english/phase2/drafts
node content/english/phase2/check.mjs content/english/phase2/drafts
```
The composer is local/offline; it uses 339 distinct scenarios (old plus newly written contexts), topic-specific new grammatical constructions, stage and checkpoint allocation, actual question and solution JSON, answer reasons, rules, rule application, steps, two examples, common errors, tricks, and notes. The old coverage source was reproduced and all ten existing uncompressed shard SHA-256 hashes matched PR #82's manifest.
 
The generated snapshot consists of 26 gzip JSONL shards, whose counts and hashes are in `drafts/snapshot-manifest.json`. Reproduce from source if a shard is absent. All candidate IDs use a separate prefix and every row is marked unreviewed.

## Actual local test run (PGlite, isolated PostgreSQL engine)
- 18,125/18,125 SQL shape and scope checks; 18,125 distinct SQL normalized prompts across previous + new English.
- 36,250 real SQL grading checks: 18,125 correct accepted and 18,125 deliberately wrong rejected; 2,539/2,539 case-sensitive checks.
- 500 levels and all 50 checkpoint scopes checked against actual curriculum; exact counts and per-format quotas verified.
- 2,964 candidate attempts rejected/replaced during generation: 223 normalized duplicates, 29 operation duplicates, 1,006 lexical near-match candidates, 223 invalid constructions, 1,483 exact repeated grammatical cores. These are rejected **candidate attempts**, not stored rejected questions.
- SQL shape and response testing verifies metadata and grader behavior, not pedagogical accuracy or universal semantic equivalence. Lexical threshold >0.88 against an inverted index of old+new prompts and exact core keys are preliminary heuristics only; rule frames repeat intentionally across distinct scenarios. Do not claim every item differs semantically. Independent editorial review, naturalness, ambiguity and individual difficulty calibration remain necessary. Some reading items use targeted grammar retrieval rather than open inference; constrained writing uses exact accepted variants rather than general writing evaluation. The phase is complete only in draft count, not in validation/release quality.
- Production was not written or activated; no live load test or production grading check. Previous Phase 2 audit confirmed both gates disabled. Keep both off.

The latest manual editorial correction commit `14919ebad7bb4fae9c4f0e0bd9e6bb97555dd35e` was included in the final rerun. All 12,950 generated records remained byte-identical (SHA-256 e4ea3d49de74b0811fd3d4e76558ae0e59f2b29f13b9a9fb53519ca16f2dd881). The final SQL test rerun passed as recorded. The full verified snapshot was also provided as a separate checkpoint archive to the owner, since remote binary uploads are slow. Repository manifest lists all 26 intended shards; if not all are present, regenerate from source and verify hashes before using the snapshot.
