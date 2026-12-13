# Brahmastra Learning

Installable English and Hindi learning app with guided lessons, writing practice, vocabulary, daily quizzes, Sunday tests, GK, games, progress sync and study reminders.

[Open the live app](https://roushanbobdj1.github.io/brahmastra-learning/) · [Download v0.8.2 source](Brahmastra_Learning_Source_v0.8.2.zip)

## Learners

Sign in on mobile or laptop. New learners complete course setup first: choose languages, starting and target levels, daily minutes and reminder time. Missed days do not end the course. Progress syncs in Supabase. The Sunday test and opt-in leaderboard provide review and motivation.

Writing practice now sends a learner answer to a private Supabase Edge Function for a Gemini rubric on task completion, clarity, language accuracy and structure. A passing evaluation is required to finish the lesson. Feedback and retries are saved per learner. Speaking practice currently records duration and self-review; it does not yet assess pronunciation or fluency. The existing course inventory is still limited, so the app does not certify Master-level proficiency.

## AI course and question management

The scheduled editorial-ai job fills gaps in the question bank and can create English/Hindi lessons and vocabulary when their inventory is below target. Valid scheduled items publish automatically after database validation and duplicate checks. The administration dashboard shows coverage and generation reports; normal daily publishing does not require a person to approve items. Gemini quotas, generation failures and current-affairs source checks can reduce output. Generated educational content should still be monitored for quality.

Current affairs require a recent event date and source. The job runs at the configured time and can retry a short run later. A signed-in learner writing is assessed separately by learning-tutor, with a daily attempt limit.

## Source and deployment

The v0.8.2 archive contains the Vite/React app, SQL migrations and Supabase Edge Functions. GitHub Pages verifies the archive SHA-256 and builds it via .github/workflows/pages.yml. Gemini and service-role secrets stay in Supabase Function Secrets, never in the browser build or public repository. Read the archive README and migrations for setup and operational details.

## Latest visible update

The admin dashboard now shows the live version, published lesson and word counts, and where to find learner writing feedback. Installed apps may need to be closed and reopened to update. An administrator account opens the dashboard only; use a separate learner account to test a lesson.

## Course day estimate

The day count covers only unfinished, currently published lessons in the selected language and levels. It uses lesson minutes and reserves five minutes of each study session for review. New lessons may extend the estimate; it is not a Master-level completion forecast.
