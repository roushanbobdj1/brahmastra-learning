# Brahmastra Learning

Installable English and Hindi learning app with a guided course, writing and speaking practice, daily vocabulary, quizzes, weekly tests, GK, games, progress sync and reminders.

[Open the live app](https://roushanbobdj1.github.io/brahmastra-learning/) · [Download v0.7.5 source](Brahmastra_Learning_Source_v0.7.5.zip)

## Learners

Sign in with the same email on mobile and laptop. New learners must complete course setup before opening lessons; if they close the app midway, setup appears again on the next visit. Set your language, starting and target levels, daily minutes and study reminder. Practice at your own pace; missed days do not end the course. Your lessons, quizzes and word reviews sync through Supabase. The weekly test runs on Sunday and the leaderboard is opt-in.

## Administration

Approved administrators open a dedicated dashboard after login. It includes content editing, user overview, generation runs, question coverage and automation settings. The role is enforced in Supabase. Daily Gemini runs create up to 24 questions according to configured subject quotas, spread language questions across underrepresented levels and publish valid scheduled questions when automatic publishing is enabled. A single later retry seeks cited current-affairs questions if the morning run produced none. Current affairs are published only with a recent event date and grounded source; otherwise the regular GK bank stays available. Gemini quotas and source availability can prevent fresh questions, so monitor the dashboard.

## Source and deployment

The source archive contains the Vite/React app, SQL migrations, Supabase Edge Functions and setup instructions. GitHub Pages builds the archive pinned by SHA-256 in `.github/workflows/pages.yml`. The Gemini key stays in Supabase Function Secrets, never in the browser build or repository. See the README inside the source archive for setup and migration details.

## Gemini rate limits

The v0.7.2 live current-affairs test received Gemini HTTP 429 and published no new questions. The v0.7.3 Edge Function reports the rate limit in Content Studio and skips the immediate second grounding request. To apply the fix, deploy `editorial-ai` from the updated archive in Supabase. Under **Automation → Generate now**, request one Current affairs question and check that the draft has a cited source and event date once Gemini requests succeed. Check the next scheduled run separately to verify automatic publishing.

## Adaptive daily publishing

v0.7.4 uses the published question bank to request only missing inventory. The default targets are 12 eligible questions per English or Hindi level and per quiz mode, 12 regular GK questions per mode, and one recent, cited Current Affairs question checked today. The four subject limits in Automation cap the number requested. A subject with sufficient coverage makes no Gemini request. A short run can retry once after 30 minutes. The admin dashboard shows coverage, generated and published counts, and rate-limit or source-check failures.

To activate v0.7.4, apply [migration 009](Brahmastra_v0.7.4_Adaptive_Editorial.sql) after migration 008 and deploy `editorial-ai` from the v0.7.4 archive in the connected Supabase project. After the frontend deploys, check that **Run automatically every day** and **Automatically publish scheduled questions** are enabled. Existing counts become maximums, and the existing schedule and secrets are reused.
