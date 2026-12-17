# Final Practice Plan — staged implementation (PR 81)

## Release status

This draft does not enable the new path or schedule a generation worker. The
build flag `VITE_LEVEL_PATH_ENABLED` defaults off; the independent database
release flag defaults false. `set_level_path_release(true)` refuses to enable
until all 500 initial levels are marked ready via the publication gate. The
existing live practice bank was emptied separately at the owner's request.
Nothing in this PR restores old practice content or changes Word Course, Math,
Current Affairs, Application Writing or Games data.

## Curriculum and assessment

The curriculum migration stores a short bilingual lesson (topic, grammar rule,
example, progressively more demanding learning objective, global difficulty
and within-topic stage) per level. The following ranges are ordered exactly as
the final plan:

| Levels | English | Hindi |
| --- | --- | --- |
| 1–25 | Noun, Pronoun, Articles | संज्ञा, सर्वनाम, लिंग |
| 26–50 | Verb, Adjective, Adverb | क्रिया, विशेषण, क्रिया विशेषण |
| 51–75 | Basic Tenses, Prepositions | काल, वचन, कारक |
| 76–100 | Sentence Formation, Revision | वाक्य निर्माण, वाक्य शुद्धि |
| 101–200 | All Tenses, Modals, Conjunctions | संधि, समास, उपसर्ग, प्रत्यय |
| 201–300 | Voice, Narration, Clauses | वाच्य, मुहावरे, पर्यायवाची |
| 301–400 | Advanced Grammar, Editing | अलंकार, रस, उन्नत व्याकरण |
| 401–500 | Professional and competitive English | प्रतियोगी हिंदी, भाषा दक्षता |

Each 10th level is a revision checkpoint (scope: last ten levels, inclusive),
each 100th is category mastery (scope: last 100, inclusive, replaces the
ordinary revision checkpoint). The publication gate requires representation
of all topics in that scope in each language bank. All assessments use the
same progression rule. Weak-topic revision is automatically selected from
reviewed earlier/current questions; it updates weakness and accuracy, not
the current level. The dashboard presents the latest correction and offers
the revision exercise. The next progression test prioritizes weaknesses when
it has relevant questions.

Each attempt uses the same required mix. For Both, the allocation below is for
odd levels; on even levels English and Hindi exchange columns. Both totals
always equal 10 per language. Single language uses the Total column.

| Content format | Total | English Both | Hindi Both | Original 2-attempt minimum (superseded) |
| --- | ---: | ---: | ---: | ---: |
| MCQ | 4 | 2 | 2 | 8 |
| Fill | 3 | 2 | 1 | 6 |
| Find mistake | 2 | 1 | 1 | 4 |
| Correction | 2 | 1 | 1 | 4 |
| Arrangement | 2 | 1 | 1 | 4 |
| Vocabulary | 2 | 1 | 1 | 4 |
| Matching | 1 | 0 | 1 | 2 |
| Transformation | 1 | 1 | 0 | 2 |
| Reading | 2 | 1 | 1 | 4 |
| Sentence creation | 1 | 0 | 1 | 2 |
| **Total** | **20** | **10** | **10** | **40** |

The original two-attempt minimum is superseded by the final capacity gate.
A regular level requires 60 reviewed questions per language, a revision
checkpoint 80, and mastery 100, with each format's per-attempt quota
multiplied by 3, 4, or 5 respectively. The initial catalog needs 62,200
reviewed questions across both languages. No bank is marked ready from
mere structural checks or unreviewed draft counts. Selection avoids the immediately previous attempt
before favoring weak topics; once the bank is finite repeated attempts can
reuse older questions. Attempts snapshot keys and feedback; submitted answers
are idempotent. A pass requires 16/20 and, for Both, at least 8/10 in each.
There is no date-based cap. Preference changes apply on the next level.

Feedback includes correct answer, explanation, grammar rule, application,
method, two examples, common mistake and trick. Sentence creation currently
uses **constrained instructions and reviewed accepted variants**. It cannot
reliably grade arbitrary valid free-form sentences yet. This is a release
limitation, not a claim of open-ended proficiency grading.

## Legacy mapping and rollback

The old practice tables and study plans are untouched. Initialize new progress
lazily on the first authenticated level-path request; record the old progress
row as JSON and the mapped start in `level_migration_log`. The mapping version
is 1. A mapped position is not historical evidence of passing new levels.

| Old current step | Mapped starting level |
| --- | --- |
| Not placed / no old progress | 1 |
| 1–10 | 1 + floor((step−1) × 100/10) |
| 11–30 | 101 + floor((step−11) × 100/20) |
| 31–60 | 201 + floor((step−31) × 100/30) |
| 61–100 | 301 + floor((step−61) × 100/40) |
| 101–150 | 401 + floor((step−101) × 100/50) |
| 151 (completed legacy path) | 501 |

Rollback is a switch, not a reverse overwrite: set the server release flag
false and build without the client flag; legacy progress remains available
in its original schema, and new progress/attempts are retained if re-enabled.
This does not recreate the deliberately deleted legacy practice bank.
Re-enabling resumes the same new progress, without remapping. No migration
or release was run against production in this phase.

## Generation and quality

The new service worker claims small jobs for each format and language. It
fills the initial 500 before reserving a buffer of up to five levels ahead
of active learner demand beyond 500. No one-level-per-day quota exists.
The existing Gemini quota router handles per-account/shared quota and
priority allocation. Generation and separate review are distinct requests.
Persisted draft batches survive quota waits; retries back off. The SQL
persistence boundary checks language, scope, format, answer membership,
feedback fields and example count. A canonical semantic key (reviewed),
normalized prompt unique index, and near-duplicate token comparison against
nearby reviewed prompts and batch candidates reject duplicates, including
number changes and many name substitutions. These are heuristics plus AI
review, not an independently measured global embedding similarity system.
An editorial sampling and difficulty audit remains necessary before release.

The worker starts disabled. Only service-role RPCs can turn it on, claim,
stage, review, report, create or publish. No cron is installed. When a quota
is exhausted, existing ready levels remain available; a not-ready level
shows paused/waiting/preparing status and cannot be bypassed with unreviewed
fallback questions. The worker has not been deployed or invoked against the
live Gemini API. There is no real question inventory in this PR. Synthetic
test fixtures are strictly isolated and are not educational content.

## Verification / rollout

- Run `npm run test:level-path` and `npm run test:level-quality` locally.
- Run `npm run build` (optionally with the build flag on; the server gate
  remains authoritative).
- `npm run test:level-load` exercises 100 logical students on an isolated
  PGlite engine. This is one in-process database, not a network or production
  load benchmark. The new GitHub workflow uses a separate disposable
  PostgreSQL 17 service with a 20-connection pool and 100 concurrent logical
  users, records p50/p95/max, failed requests, grading, progression and counts.
- After a real bank is populated, measure actual generated, rejected,
  reviewed and published counts, audit difficulty and semantic collisions,
  and verify arbitrary sentence grading before opening to learners.
- Before production, confirm migrations and worker runtime on staging,
  validate user mapping on copies and run the real database workload.
  After production deployment and before release, perform a separate 100
  test-account workload through the authenticated live API, with test account
  isolation and cleanup. Record actual p95, failed requests, grading and
  progression. There are no live test numbers yet. Keep both flags disabled
  until the full release checklist passes.

### Recorded local results (17 December 2026)

| Check | Actual result |
| --- | --- |
| Local isolated level flow | PASS: 500 blueprints, exact mix, 16/20 and 8/10, fail/retry, checkpoint pass/fail, no-repeat, snapshot feedback, weak revision, migration, publication gate, quota pause and review rejection/acceptance |
| Deterministic quality guard | PASS: number normalization, repeated semantic key, wrong answer rejection, distinct candidate |
| Vite/TypeScript build, flag off and on | PASS |
| Actual educational questions generated | **0** |
| Actual educational questions rejected | **0** |
| Actual educational questions reviewed | **0** |
| Actual educational questions published | **0** |
| Ready initial levels | **0/500** |
| Production/live test | Not run; no deployment or enablement |

100 logical learner journeys in PGlite, 4,600 RPC calls (each learner fails
with 16/20 but 10/6 language split, retries without repeated IDs, passes 8/8,
and begins the next level); 100/100 success; failed requests 0, grading
errors 0, progression errors 0. The first workload took 172.06 s; moving
structural validation to a write-time constraint and sizing the format
function improved the rerun to 18.59 s. These times include local
single-engine queuing and are not live/API latency.

| Operation | Requests | Final p95 ms |
| --- | ---: | ---: |
| Overview | 100 | 152 |
| Begin | 100 | 4,068 |
| Answer | 4,000 | 313 |
| Submit | 200 | 205 |
| Retry | 100 | 4,199 |
| Next | 100 | 3,503 |

The begin/retry latency still needs a real server and HTTP benchmark.
The workflow is configured for an isolated PostgreSQL server; its status
must come from an actual Actions run. No synthetic fixture count is
included in the educational-content counts above.
