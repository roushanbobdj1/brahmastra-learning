# Practice Phase 3 — 62,000 selected draft questions

Owner-approved revised offline inventory target. This is **not** a learner release. Do not mark these drafts reviewed, activate generation, import into production, or publish based on these counts.

| Levels | Recommended attempt | Selected per level per language | English | Hindi |
|---|---:|---:|---:|---:|
| 1–100 | 10 | 40 | 4,000 | 4,000 |
| 101–200 | 10 | 50 | 5,000 | 5,000 |
| 201–300 | 15 | 60 | 6,000 | 6,000 |
| 301–400 | 15 | 70 | 7,000 | 7,000 |
| 401–500 | 20 | 90 | 9,000 | 9,000 |
| Total | | | 31,000 | 31,000 |

| Inventory | English | Hindi |
|---|---:|---:|
| Phase 1 + Phase 2 (including manual) | 18,125 | 18,050 |
| Phase 3 new drafts | 13,000 | 13,015 |
| Prior surplus retained as reserve | 125 | 65 |
| Selected target | 31,000 | 31,000 |
| Total stored draft inventory | 31,125 | 31,065 |

The simple subtraction 25,825 would underfill some levels because others already exceed their new quota. Phase 3 fills every deficit (26,015 new items) without deleting any prior content. Each language's Phase 3 manifest lists precisely the existing IDs held in reserve; omit those IDs to obtain the selected target. All 51 previously absent Phase 2 snapshots have been reproduced byte-for-byte against the existing manifest and restored.

## Verification and limitations

- New records use existing ten app-supported formats, existing curriculum level/stage/topic scopes, offline grammar construction and authored scenarios. Format scheduler balances existing counts using the app's established mix. The proposed alternative question-type percentages, variable-length attempts, 3-attempt rotation, adaptive difficulty, mastery threshold and revision behavior are **not runtime changes**.
- All 62,190 stored IDs and normalized prompts distinct within each language, via local JS check (NFKC normalization). All 26,015 new records passed structural answer/option/feedback validation and curriculum scope checks. Each of 1,000 language-level inventories has exact selected target and all ten existing formats. Phase 3 snapshots include count, raw SHA-256 and gzip SHA-256 per shard.
- English 19 and Hindi 249 new drafts retain explicit near-similarity flags. Rule frames and source contexts are reused intentionally, including across task formats. Normalized prompt/operation dedupe and near-similarity heuristics are not proof of semantic originality or correctness. Independent editorial and difficulty review, naturalness, ambiguity, distractor quality and grading/SQL verification are outstanding. Some practice is constrained written response or targeted grammar retrieval rather than unrestricted writing/reading. No SQL/PGlite or production test was run for Phase 3.
- Every new record remains unreviewed and unpublished; no runtime, migration or production state changes.

## Reproduce / verify
From the application root (Node.js):
```sh
node content/english/phase2/build.mjs /tmp/en2
node content/hindi/phase2/build.mjs /tmp/hi2
node content/english/phase3/build.mjs /tmp/en3 /tmp/en2/drafts.jsonl
node content/hindi/phase3/build.mjs /tmp/hi3 /tmp/hi2/drafts.jsonl
node content/practice-phase3/check.mjs en /tmp/en2/drafts.jsonl /tmp/en3/drafts.jsonl /tmp/en3/snapshot
node content/practice-phase3/check.mjs hi /tmp/hi2/drafts.jsonl /tmp/hi3/drafts.jsonl /tmp/hi3/snapshot
# Verify committed snapshots and selected inventory directly:
node content/practice-phase3/check.mjs en
node content/practice-phase3/check.mjs hi
```

## Release candidate follow-up

See [RELEASE.md](RELEASE.md): the full actual bank passed isolated SQL checks and a proposed variable-attempt migration aligns runtime with the new bank size. Independent editorial review and production rollout remain pending. Automated screening queues are included separately.
