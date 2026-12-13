# Brahmastra Learning

Brahmastra is an installable English and Hindi learning app. The learner dashboard tracks assigned study days, lesson minutes and streaks. Each saved day carries over until the learner passes every assigned lesson with at least 80/100. The course remains available across missed days.

[Open the deployed app](https://roushanbobdj1.github.io/brahmastra-learning/) · [Download the v0.9.0 source](Brahmastra_Learning_Source_v0.9.0.zip)

## Run locally

Extract the archive and open the enclosed `brahmastra-learning` directory. Run `npm ci`, `npm test`, then `npm run build`. Use `npm run dev` for the development server. The test creates a temporary PostgreSQL-compatible database, applies the migrations and seed, and exercises learning and assessment rules.

## Release order

1. Apply the additive migrations from `202612140014` onward to the existing Supabase project after checking its migration history. Older installations need the preceding migrations as well. Keep the existing student data.
2. Deploy the updated `learning-tutor` and `editorial-ai` functions and the new `weekly-tutor`, `skill-review` and `course-roadmap` functions. They use the project's Supabase credentials and Gemini secrets. The frontend receives only public configuration.
3. Verify the editorial schedule, daily editions, authenticated learner flow and admin access on the target project. A push to main runs GitHub Pages, which verifies the archive, runs the database tests and builds the app.

Daily Words, Daily Quiz and GK editions use India time. Daily plans and study streaks use the student's configured timezone. A gap in published inventory can delay a new edition. Generated assessments depend on the configured Gemini model and available quota.
