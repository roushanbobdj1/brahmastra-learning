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

### Gemini questions

Question generation and Application Writing use `GEMINI_QUESTION_API_KEY`, with `GEMINI_API_KEY` as the existing fallback. `GEMINI_VOICE_API_KEY` is reserved for a future use and is not read by current functions. Do not place server API keys in `VITE_` variables or the browser. The Listen/TTS feature and its course audio queue have been removed. Speaking Practice microphone input remains available. Apply `20261215160000_remove_listen_tts.sql` to remove the old queue and quota tables.

Scheduled current affairs prefer the dated publisher feeds first, with Search grounding as a fallback when those feeds cannot supply evidence. The structured news request uses at most six evidence snippets, a minimal thinking budget on Flash-Lite and a 40-second response window; ordinary content retains its shorter request budget. This avoids relying on a separately exhausted Search quota and accommodates live news-generation latency.

### Application Writing

Apply the Application Writing migrations, including `20261216194000_application_writing_queue.sql`. The queue worker uses the project's existing `brahmastra_project_url` and `brahmastra_editorial_cron_secret` Vault entries and the Edge Function's `EDITORIAL_CRON_SECRET`. Publish the frontend and deploy `application-writing` with the matching queue support.

English and Hindi each have 50 levels. Learners submit an answer, see its pending status, and can return to the test for the result. Grading checks four criteria and unlocks the next level at 90%. Use fictional details because the draft is sent to Gemini. The queue deletes the stored draft after grading, a terminal failure, or seven days waiting. Results and course progress remain available.

The worker runs every 30 seconds and claims up to five Writing jobs for the verified Gemini 3.1 Flash Lite model in the shared pool. The shared guard caps combined traffic at 12 requests per rolling minute, 200 per Pacific day and 160,000 estimated input tokens per rolling minute. Other Gemini workloads retain their existing admission budgets. A 429 pauses the queue until the retry time. Transient errors such as a 503 are retried with backoff up to three times. Grading still uses the configured model and records Gemini usage under `application-writing`.

## Levelled Daily Words

The Daily Words route uses 20 levels for each English initial, with 10 word slots per level. The learner studies English words and Hindi meanings, then types the English words from Hindi prompts and English clues. Nine correct answers pass a level. Three test submissions are allowed per learner-local day across the course. Progress and attempt counts are stored in Supabase and enforced by authenticated database functions. Apply the four `2026121513000*_levelled_word_bank_*.sql` migrations followed by `20261215130100_word_course_progress.sql` before publishing the frontend.

The word bank is adapted from the [Indic-English Dictionary](https://github.com/avikalpa/indic-english-dictionary), whose data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This version selects a single Hindi equivalent and clue for each entry and groups entries by initial and level. J, K, Q, X, Y and Z contain fewer than 200 distinct sourced entries, so some words recur across levels. The complete bank has 5,200 teaching slots.

### Daily Current Affairs

The separate **Current Affairs** screen offers ten source-linked questions in English and Hindi. Learners see the answer and bilingual explanation after answering; their first choice is saved per question. The mobile bottom bar opens this screen where Practice previously sat; Practice remains in More and on desktop.

`current-affairs-daily` runs on the shared Asia/Kolkata day. Its five-minute cron first fires at 00:00 IST, then retries incomplete days (up to six claims). It uses `GEMINI_VOICE_API_KEY`, the separate Gemini account that was formerly allocated to voice, while other question generation keeps `GEMINI_QUESTION_API_KEY`. It publishes only a complete, validated set of ten questions with distinct cited news reports. Publisher RSS feeds provide recent evidence, and the generation prompt avoids questions from the preceding three days. Configure `GEMINI_VOICE_API_KEY` and the existing editorial cron secret in Supabase Edge Function secrets.
