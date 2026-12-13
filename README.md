# Brahmastra Learning

Installable English and Hindi learning app with a guided course, writing and speaking practice, daily vocabulary, quizzes, weekly tests, GK, games, progress sync and reminders.

[Open the live app](https://roushanbobdj1.github.io/brahmastra-learning/) · [Download v0.7.2 source](Brahmastra_Learning_Source_v0.7.2.zip)

## Learners

Sign in with the same email on mobile and laptop. Set your language, starting and target levels, daily minutes and study reminder. Practice at your own pace; missed days do not end the course. Your lessons, quizzes and word reviews sync through Supabase. The weekly test runs on Sunday and the leaderboard is opt-in.

## Administration

Approved administrators open a dedicated dashboard after login. It includes content editing, user overview, generation runs, question coverage and automation settings. The role is enforced in Supabase. Daily Gemini runs create up to 24 questions according to configured subject quotas, spread language questions across underrepresented levels and publish valid scheduled questions when automatic publishing is enabled. A single later retry seeks cited current-affairs questions if the morning run produced none. Current affairs are published only with a recent event date and grounded source; otherwise the regular GK bank stays available. Gemini quotas and source availability can prevent fresh questions, so monitor the dashboard.

## Source and deployment

The source archive contains the Vite/React app, SQL migrations, Supabase Edge Functions and setup instructions. GitHub Pages builds the archive pinned by SHA-256 in `.github/workflows/pages.yml`. The Gemini key stays in Supabase Function Secrets, never in the browser build or repository. See the README inside the source archive for setup and migration details.
