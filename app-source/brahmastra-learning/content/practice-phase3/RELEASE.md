# Phase 3 release candidate: 62,000 selected questions

**Status: not released to learners.** Drafts have not been editorially approved. This migration is intentionally fail-closed, requires release and generation gates to be paused, and does not import any content or change gate settings.

## Revised policy

| Levels | Attempt size | Reviewed bank per language |
|---|---:|---:|
| 1–100 | 10 | 40 |
| 101–200 | 10 | 50 |
| 201–300 | 15 | 60 |
| 301–400 | 15 | 70 |
| 401–500 | 20 | 90 |

A level is publishable when both languages have the target number of independently reviewed, structurally valid questions, all ten supported formats represented, and full checkpoint topic scope. Limited mode checks the requested language(s). The previous 20-question exact per-format release quota would block 221 selected inventory levels in each language. The new attempt algorithm rotates formats from the currently available reviewed bank; it exhausts unseen questions before any repeats, then uses least-recently-seen with weak-topic preference and random ordering. It does not enforce the original fixed per-attempt percentages. Three fresh attempts fit every complete band. For Both, odd 15-item levels use 8 English/7 Hindi; even use 7 English/8 Hindi. A pass requires at least 80% overall and 80% in each language for Both. Master Plus retains the prior 20-question exact format mix and capacity. Existing attempts retain their snapshot length and answers. The client uses the server-provided size with a 20-item fallback for old servers.

## Isolated checks (18 December 2026)

- 62,190/62,190 stored actual rows passed original PostgreSQL-compatible shape, per-question curriculum scope, correct grading, wrong grading, and SQL normalized prompt uniqueness against the latest existing migrations. Every selected language-level cell has all ten formats and complete checkpoint topic scope.
- 62,000 selected (31,000/language); 190 previous surplus are reserved.
- 612 selected vocabulary records contain the normalized correct answer in their prompt (182 EN, 430 HI). 312 selected records have pre-existing lexical similarity flags (19 EN, 293 HI). These counts may overlap. They are candidates requiring editorial adjudication, not proof every flagged item is invalid. The review queues are not approval manifests. Structural/grade success is not a semantic quality guarantee.
- Local PGlite variable-attempt regression passed, using synthetic fixtures only; checks migration refusal with a live gate, old 20-item resume, 10/15/20 size, 3 distinct attempts, fail/pass and bilingual thresholds, reviewed-only capacity, full-release refusal and paused generation.
- No production DB or authenticated live learner verification. No production approval/import.

Run locally from the app directory:

```sh
npm ci
node content/practice-phase3/sql-check.mjs en /tmp/english-review-queue.jsonl
node content/practice-phase3/sql-check.mjs hi /tmp/hindi-review-queue.jsonl
node tests/level-variable-attempts.mjs
```

## Production rollout (authorized Supabase operator)

1. Verify actual existing migration history, server settings and a restorable backup. Confirm both practice release modes and generation are paused; if either mode is live, arrange an explicit rollout window. Do not delete existing progress, attempts or banks.
2. Review the selected inventory in the original draft sources/snapshots using the queues (resolve visible answers, ambiguity, semantic duplicates, difficulty, and language accuracy). Amend and revalidate wrong items before approval. Independently reviewed rows require honest review provenance and semantic keys. Do not bulk-set reviewed=true from automated tests or this migration.
3. Apply existing missing migrations in chronological order on staging, then `20261218140000_level_variable_attempts.sql`. Import only approved items into the private bank and map each to its assigned level and language. Keep both release gates false until verified. Verify actual reviewed/valid counts, format coverage, and topic scope for every language-level cell; publish each complete bilingual cell using the service-role publication RPC. Validate authenticated attempts in staging including both languages, history, failed and passed submissions, and resume.
4. Deploy the matching frontend and migration to production, import approved content transactionally, verify actual readiness, and run an authenticated isolated pilot. Only then call `set_level_path_release(true)` as service role. The gate refuses if any of the 500 initial levels is incomplete. Limited mode is an alternative after at least one approved complete starting level. Generation remains separately disabled.
5. Verify learner-facing Practice and monitor errors. Rollback: `set_level_path_release(false)` pauses both modes without deleting progress or attempt snapshots. No database or service-role credential should be committed to GitHub or placed in frontend configuration.
