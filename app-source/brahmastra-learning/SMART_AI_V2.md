# Smart AI Engine V2 (staged rollout)

This change is intentionally bank-first and uses dedicated workloads, not key
rotation to evade a provider's limits. API 1 (GEMINI_QUESTION_API_KEY, legacy
GEMINI_API_KEY) generates practice. API 2 (GEMINI_LEARNING_API_KEY, existing
GEMINI_VOICE_API_KEY alias) verifies practice and serves editorial, current
affairs and writing. There is no cross-account fallback. Use only authorized
projects and workloads consistent with the Gemini terms. Google applies limits
per project, not per account/key, and RPD resets at Pacific midnight.

## Deployment checklist
1. Verify Gemini's current terms including age requirements. Do not enable the
   integration in an app directed to or likely to be accessed by under-18s.
   Do not send personal/confidential data to unpaid Gemini services. Review
   writing assessment privacy separately; use an eligible alternative if needed.
2. Verify both projects and their model-specific limits in AI Studio. The
   provided ceilings are conservative examples, NOT measured provider quotas.
   Configure limits no higher than the lowest relevant model limit. Set
   GEMINI_SEPARATE_PROJECTS_CONFIRMED=true only after confirming distinct
   authorized quota projects; otherwise all workloads share the 'shared' pool.
3. Pause the existing practice/editorial/current-affairs cron jobs during the
   migration/deploy window. Apply the new migration before deploying updated
   Edge Functions. Deploy practice-generator, editorial-ai, application-writing
   and current-affairs-daily together so all routes use the new quota admission.
   No secret values should enter GitHub or frontend environment files.
4. Use Content Studio > Smart AI Engine V2 to set verified ceilings and inspect
   quotas. Enable automatic practice refill only after smoke tests. The
   migration intentionally defaults refill to OFF. Resume existing cron jobs
   after verifying their updated handlers.
5. Confirm the first active, deficient inventory cell is replenished, reviewed,
   and selected by practice. Verify both key routes, budget denial, no key
   fallback, no invalid content and that existing attempts resume. Review
   current affairs and writing with synthetic adult data.
6. To rollback, disable refill and restore prior Edge Functions in a planned
   maintenance window; the additive tables and approved questions can remain.

A request reserves budget atomically before reaching Gemini. The ledger includes
failed or abandoned calls, and uses an approximate conservative input-size
estimate plus provider-reported input tokens. This is an app guard, not Google's
live quota counter or a guarantee against 429. Existing bank and scoring remain
available on failure. Provider 429 stops the pool; no retries through another
key/model. Separate project pools still must comply with provider terms.

Refill considers current/next step for recently active learners, same eligible
inventory as practice selection, and a minimum of 30 MCQs. It requests at most
10 per job, 200 requested per day, 3 attempts per step/language per day. Hindi
step 1 remains curated. Drafts must pass structural and independent AI review;
AI review is not human certification and can still miss semantic errors.
Existing authored and historical questions are preserved. The initial rollout
does not rewrite historical bank records or the adaptive selection algorithm.

Generation and independent review run in separate cron invocations. Drafts remain private and pending for at least 70 seconds; review failures are retried with backoff, without regenerating content or publishing unreviewed items. This permits a conservative one-request-per-minute shared pool.
