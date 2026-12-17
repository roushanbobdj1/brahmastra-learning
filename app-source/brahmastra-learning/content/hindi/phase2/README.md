# Hindi Practice Phase 2 — private draft inventory
**Do not import, mark reviewed, validate editorially, publish, or enable Practice from this directory.** This is a proposed offline content bank only. No Gemini, API, production generator, or learner data changes.

- Prior coverage: 5,000 Hindi drafts (10 per level, reproduced against all ten prior manifest hashes).
- Phase 2: 13,050 new drafts: 25 independently written Level 1 drafts already in `../../phase2-manual/drafts.jsonl`, plus 13,025 offline rule-composed drafts in the 27-shard snapshot.
- Total proposed Hindi inventory: 18,050. Normal: 450 × 35; revision: 45 × 45; mastery: 5 × 55.
- Per-level additions 25/35/45, all ten formats. Revision/mastery scope from existing curriculum. Inventory capacity is one complete 20-item attempt for 450 normal levels; two for 50 checkpoints. Three fresh normal attempts require a further phase. This is inventory, not usable reviewed content.
- 235 source scenarios (old and newly authored), new grammar contrast patterns, literary lines and lexicon. Offline construction is deterministic. The level/stage metadata follows curriculum progression; difficulty calibration, naturalness, ambiguity, alternate acceptable answers, genuine free writing and reading comprehension pedagogy still need independent Hindi editorial review.
- Candidate rejection events: normalized 1,156; operation 286; token near-match 9,885; invalid construction 858; repeated core 8,238. These are *candidate attempts*, not rejected retained questions or independently reviewed questions. 47 retained candidates have explicit similarity flags after the retry budget, all still drafts. Token similarity and construction keys are heuristics, not proof of semantic uniqueness. Paired responses were mechanically finalized to remove placeholder blanks from guided sentence-writing answer keys.
- All 13,050 new records unreviewed and unpublished; zero independently rejected/reviewed/validated/published in this phase. The earlier 5,000 drafts are unchanged. Do not interpret automated SQL shape or grading tests as editorial review.

## Reproduce locally
From app root with Node and the existing PGlite dev dependency:
```sh
node content/hindi/phase2/build.mjs /tmp/hindi-phase2
node content/hindi/phase2/snapshot.mjs /tmp/hindi-phase2
node content/hindi/phase2/check.mjs content/hindi/phase2/drafts
```
The build script uses the existing Hindi coverage files, manual draft JSONL and SQL curriculum; it writes local files only. The check script executes existing app SQL shape, scope, normalized uniqueness, and correct/incorrect grading. Snapshot-manifest records exact gzip/uncompressed hashes and counts; binaries may be supplied separately in the full archive if connector upload cannot finish. Each record is a draft, not approved content.
