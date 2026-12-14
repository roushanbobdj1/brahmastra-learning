# Brahmastra Learning

Brahmastra uses daily questions to progress through 150 steps: Beginner 1–10, Foundation 1–20, Intermediate 1–30, Advanced 1–40, and Master 1–50. Sign-in, setup, and placement gate the learner dashboard. Beginner starts at step 1. Every other selected level has a saved, server-graded ten-question check; eight correct starts that level, otherwise the immediately lower level.

Each study minute assigns one question. The learner passes at 80%, can retry a failed step on the same day, and can advance only one step per learner study date. Answers, feedback, assignments, and progression are stored in private Supabase tables behind authenticated RPCs. Daily Quiz, Weekly Test, Daily Words, GK & Skills, Games, reminders, Profile, and the opt-in leaderboard remain available. Weekly Test now draws from the practice bank.

## Local checks

From `app-source/brahmastra-learning`:

```sh
npm ci
npm run seed:practice
node tests/practice-bank.mjs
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

This branch does not apply migrations to a live database, delete legacy learner records, deploy production, or merge. The old schema and historical records stay intact pending separate approval. Existing weekly editions can remain available for their saved week.

## Review status

The local build and disposable database integration flow pass. A connected Supabase project, live Gemini quota, authenticated browser sessions, cross-device resume, and mobile interaction still need staging verification before release. Review the authored Hindi prompts and translations before public rollout.
