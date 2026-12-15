# Brahmastra Learning

Brahmastra uses daily questions to progress through 150 steps: Beginner 1–10, Foundation 1–20, Intermediate 1–30, Advanced 1–40, and Master 1–50. Sign-in, setup, and placement gate the learner dashboard. Beginner starts at step 1. Every other selected level has a saved, server-graded ten-question check; eight correct starts that level, otherwise the immediately lower level.

Each study minute assigns one question. The learner passes at 80%, can retry a failed step on the same day, and can advance only one step per learner study date. Answers, feedback, assignments, and progression are stored in private Supabase tables behind authenticated RPCs. Daily Quiz, Weekly Test, Daily Words, GK & Skills, Games, reminders, Profile, and the opt-in leaderboard remain available. Weekly Test now draws from the practice bank.

## Local checks

From `app-source/brahmastra-learning`:

```sh
npm ci
npm run seed:practice
node tests/practice-bank.mjs
npm run test:practice
npm run build
node tests/speech.mjs
```

`practice-coverage.json` records the generated seed coverage. The starter questions come from the authored pilot curriculum and the curated bilingual lexicon. `practice-seed.sql` is generated from those sources. Run `npm run seed:practice` again after editing them.

`tests/practice_flow.sql` is a transactional integration test for a disposable, seeded PostgreSQL database. It checks all 150 steps, question formats, placement, private answers, 10 and 60 question assignments, same-day retries, one-step progression, history, leaderboard activity, and weekly review. It rolls back its fixtures.

## Deployment order

1. Apply all existing migrations through `20261214142824_sync_course_progress.sql` if the project does not already have them. Preserve the existing database and migration history.
2. Apply `20261214190000_practice_steps.sql`, `20261214191000_practice_generation.sql`, `20261214192000_practice_activity.sql`, and `20261214193000_practice_weekly.sql` in that order.
3. Apply `supabase/seed.sql` for Daily Quiz and GK starter content, then `practice-seed.sql` for the 150-step bank. These seeds upsert catalog content and do not delete learner records.
4. Deploy the updated `editorial-ai` function and the new `practice-generator` function. Keep `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `EDITORIAL_CRON_SECRET` in Supabase Function Secrets. The practice generator uses the existing editorial cron secret. The starter bank serves assignments when Gemini is unavailable.
5. After setting `brahmastra_project_url` and `brahmastra_editorial_cron_secret` in Supabase Vault, apply `supabase/schedule-practice.sql`. It calls the generator in bounded batches every five minutes. Check Content Studio → Practice bank for per-step coverage and the daily generation count. The target is five shared new questions per step per day, or 750 total, subject to Gemini quota and validation.
6. Build and deploy the frontend with the existing public Supabase URL and publishable key. Verify setup and practice with a new learner and an existing learner before releasing to everyone.

Roll out the matching migration and generator together. Keep historical learner records and completed weekly editions intact. The question-selection migration is compatible with the previous admin payload during frontend rollout.

## Review status

The local build and disposable database integration flow pass. A connected Supabase project, live Gemini quota, authenticated browser sessions, cross-device resume, and mobile interaction still need staging verification before release. Review the authored Hindi prompts and translations before public rollout.

## Level-safe question selection

Apply `20261214194000_smart_question_selection.sql` and `20261214194100_preserve_safe_resumed_questions.sql` after the practice migrations and redeploy `practice-generator`. The selector now enforces a curriculum-day ceiling inside each tier, removes duplicate prompts, reserves a fifth of each batch for recent weak skills, and prefers unseen questions. It draws only from the current and preceding three steps in the same tier, with elementary recognition tasks available throughout Beginner. Questions are presented from simpler to later topics. The existing 80% pass threshold and daily advancement limit are retained.

Beginner Step 1 uses letter recognition and greetings; sentence translation, arrangement and the old abstract beginner lexicon are excluded. Beginner AI drafts require an editor review. Content Studio shows eligible coverage and lets editors review a generated MCQ with its curriculum position and skill. The generator supplies the same curriculum metadata for future drafts; legacy generated items without that metadata remain ineligible. Older admin clients can still save trusted manual questions during rollout.

Placement and weekly review share the same eligibility policy. Resuming a daily attempt replaces only unanswered questions that fail the new policy; answered questions and completed results remain intact. Unsubmitted weekly editions with unsafe questions are rebuilt. `npm run test:practice` creates an isolated Postgres runtime, applies all migrations and the practice seed, checks all 300 step/language pools, and tests assignment, resume repair, grading, placement, retries, progression and weekly review without using live learner data.

## Missed learning days

Apply `20261214194200_completion_based_practice_days.sql` after the selection migrations. An unfinished practice attempt resumes with the same saved questions, option order and answers even after midnight or several missed days. The learning-day counter and level change only after every assigned question is answered and the learner passes at 80%. A resumed pass is credited to the learner’s local completion date, and another step cannot be earned on that same date. History and streaks use completion dates; original assignment dates remain stored. Date changes and missed days never grant completion credit.

## Reliable daily generation

Apply `20261215000000_reliable_daily_generation.sql`, then deploy `practice-generator` and `editorial-ai` with the shared Gemini usage module. Practice claims five steps per minute, generates them in parallel, rotates across all five tiers, and retries rejected/failed output with exponential backoff. It stops at five accepted questions per step per India calendar date (750 total), with a 24-attempt safety cap. Normal first-pass capacity is about 30 minutes per day; provider outages/quota limits can delay completion. Partial retries request only the missing count, and every claimed job is released even if another gets HTTP 429. Practice usage is now metered.

The editorial cron runs every five minutes from midnight by default; custom non-default times remain intact. A scheduled row can be retried up to 48 times with backoff instead of permanently blocking after its first failure. New daily English/Hindi/GK/current-affairs targets count fresh published questions, rather than mistaking a stocked evergreen bank for new daily output. Scheduled language questions support the shared Beginner/Foundation daily quiz; all five proficiency tiers receive their own practice questions. The automatic editorial model uses its feature-specific setting or the working practice model, while manual generation retains its model preference with one bounded fallback.

Daily Words and GK/Skills topics refill today's and tomorrow's editions. Partial topic editions append new snapshots without replacing quizzes, learned words or previous topics. A late cited current-affairs card can append to a full six-topic edition; ungrounded claims are never substituted. Source verification metadata now matches what the live feed actually checks. The obsolete one-shot current-refill and three-attempt daily-retry cron jobs are consolidated into this worker. Disabled automation and publication preferences remain respected.

`npm run test:practice` now also verifies fair tier scheduling, retry recovery/backoff, fresh daily GK targets, cited-news publication, partial-edition completion, cron configuration and usage metering. Provider-boundary tests exercise the real handlers with fake Gemini responses, including a rate-limited practice job, model fallback and refusal to generate unsourced news.

Apply `20261215000100_news_evidence_dates.sql` with the RSS fallback and deploy the additional `_shared/news-evidence.ts` dependency. When Search grounding is rate limited or returns no supported facts, current affairs can use recent publisher RSS headlines/descriptions from BBC News or PIB, with original article links and explicit publication-date provenance. Stale/future items, unsupported domains, unsafe XML declarations and sensitive developing reports are excluded. RSS publication dates render as “Published”, never as an inferred event date. No unsourced replacement is generated if both grounding and the publisher feeds are unavailable.

### Two Gemini API projects

Apply `20261215010000_dual_gemini_accounts.sql` and deploy `practice-generator`, `editorial-ai`, `lesson-voice`, and `course-voice-warm` with `_shared/gemini-router.ts` and `_shared/gemini-usage.ts`. Set `GEMINI_QUESTION_API_KEY` for the question project and `GEMINI_VOICE_API_KEY` for the voice project in **Supabase Function Secrets**. The old `GEMINI_API_KEY` remains a question-key fallback during migration. Use API keys from **different Google Cloud projects**; multiple keys in one project share its quota. Never place either key in `VITE_` variables, GitHub, or the browser.

Questions prefer the question account and voice prefers the voice account. An HTTP 429 temporarily cools that account for 5 minutes, or the provider's `Retry-After` (30 seconds to 1 hour), and immediately tries the other configured account. Transient 5xx and network failures try the other account as well. After cooldown expires the next request probes its preferred account again. If both accounts are unavailable, existing question generation retries later and saved voice clips still play. The application-level new voice limit remains in place.

### Course voice delivery

Apply `20261215030000_course_voice_delivery.sql` and deploy `lesson-voice`. The migration restores the 300-text, two-voice queue to source control without replacing completed jobs, schedules `course-voice-warm` every five minutes while work is eligible, and clears the stale pause recorded against the previous single-key account. Provider quota pauses and per-job retry limits still apply. The lesson voice endpoint checks finished course clips after authentication and serves them without a new Gemini call or new-audio quota charge. Other passages continue through the normal on-demand voice path.

Scheduled current affairs prefer the dated publisher feeds first, with Search grounding as a fallback when those feeds cannot supply evidence. The structured news request uses at most six evidence snippets, a minimal thinking budget on Flash-Lite and a 40-second response window; ordinary content retains its shorter request budget. This avoids relying on a separately exhausted Search quota and accommodates live news-generation latency.

### Application Writing

Apply `20261215040000_application_writing.sql` and `20261215113145_application_writing_gemini_routing.sql`, then deploy the `application-writing` Edge Function before publishing the frontend. It uses the project's existing `APP_ORIGIN` and Gemini keys. The optional `GEMINI_WRITING_MODEL` overrides the default practice model for grading.

English and Hindi each have 50 separate levels. Learners can browse all study examples, then take a test for an unlocked level with only the new scenario visible. The function checks the submission against four criteria and updates the signed-in learner's language-specific progress at 90% or higher. Only progress and the last attempt timestamp are stored in the database. Learners should use fictional details in tests because submitted text is sent to Gemini for grading.

Writing uses model-specific Gemini cooldowns for each configured key. It records grading usage under `application-writing`.

## Levelled Daily Words

The Daily Words route uses 20 levels for each English initial, with 10 word slots per level. The learner studies English words and Hindi meanings, then types the English words from Hindi prompts and English clues. Nine correct answers pass a level. Three test submissions are allowed per learner-local day across the course. Progress and attempt counts are stored in Supabase and enforced by authenticated database functions. Apply the four `2026121513000*_levelled_word_bank_*.sql` migrations followed by `20261215130100_word_course_progress.sql` before publishing the frontend.

The word bank is adapted from the [Indic-English Dictionary](https://github.com/avikalpa/indic-english-dictionary), whose data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This version selects a single Hindi equivalent and clue for each entry and groups entries by initial and level. J, K, Q, X, Y and Z contain fewer than 200 distinct sourced entries, so some words recur across levels. The complete bank has 5,200 teaching slots.
