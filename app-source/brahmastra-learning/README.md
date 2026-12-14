# Brahmastra Learning v0.9.1

## Release

The learner dashboard now has a responsive illustrated study hero, gentle motion, prominent study-day and lesson-minute cards, and a clearer daily plan. On phones, five navigation buttons stay on one row; the remaining sections open from More. The bottom content padding accounts for the bar and safe area. Reduced-motion preferences disable the animations. The study-day completion and assessment rules remain server-controlled.

The signed-in dashboard keeps the existing Welcome section. Study days are counted by the database when all assigned lessons pass. Previously completed lessons and quiz, vocabulary and assessment records remain available. Older lesson completions are retained as lesson history because they did not record full-day plans or the new assessment threshold.

Daily Quiz, Daily Words, and GK & Skills share one Asia/Kolkata date. Learner study dates and streaks use the learner's study timezone. Historical editions remain date-addressable. The activity timer counts visible, recently interacted-with lesson time in deduplicated, server-timestamped intervals. It ignores games and pauses in hidden or unfocused tabs. A browser heartbeat is not a proof of human presence.

Optional practice skip controls are available on the current Daily Quiz, Weekly Test, Daily Words, and GK & Skills editions. The Progress Tracker counts explicit skips once per edition. Undoing a skip or completing the activity removes it from the count.

## Production deployment

- The Pages workflow builds the checked-in app directory with the GitHub repository's existing public Supabase variables. Pull requests build without deploying. Pushing to `main` builds and deploys Pages.
- Apply migrations `202612140014` onward in filename order after the v0.8.3 schema. A project previously deployed with the Supabase connector can have different migration-history timestamps. Compare recorded names and database objects before applying migrations to a linked environment.
- Deploy `learning-tutor`, `editorial-ai`, `weekly-review`, `speaking-coach`, `learning-planner` and `lesson-voice` with the function configuration in `supabase/config.toml`. User endpoints validate the Supabase access token. The editorial job uses the existing scheduled secret. Gemini and service credentials stay in Supabase Function Secrets.
- Reapply `supabase/schedule-editorial.sql` to add the limited daily-edition retry. Keep the existing Vault entries and enable scheduled AI content in Content Studio.
- Placement falls back to the bundled level check. Weekly tests can fall back to recall questions derived from the learner's completed lessons. Speaking and writing AI feedback require a functioning Gemini connection. Listening uses Gemini audio through the `lesson-voice` function.

Run `tests/study_flow.sql` with `ON_ERROR_STOP` on a disposable, migrated and seeded database. The fixture rolls back its changes.

## Gemini lesson voice

Apply `202612140026_lesson_voice.sql` and deploy `lesson-voice` before releasing the web build. The function uses the existing `APP_ORIGIN` and `GEMINI_API_KEY` secrets. Enable access to `gemini-3.8-flash-lite-tts` on the Gemini project. The browser uses the existing public Supabase configuration.

The app prepares the current and next quiz prompts and the lesson practice prompt in the background. The function generates a clip on the first request and reuses it from a private Supabase Storage bucket. Edits to the text or a change of voice generate a separate clip. Normal and slow playback share the same audio. Already downloaded clips replay from memory while the page is open.

Sign-in is required for lesson audio. The sign-in page's fixed welcome sample is public. Daily limits apply to new clips (100 per learner and 250 across the project), while stored clips remain available. Run `node tests/speech.mjs` to check playback with a simulated function response.

## v0.8.3 study goal dashboard

The Home dashboard shows the chosen study-day goal and daily minutes separately from the estimate for currently published lessons. Recorded study days count distinct dates with a completed lesson or quiz since setup; missed days do not expire the goal. Daily minutes are a target, not verified elapsed time.

# Brahmastra Learning

## v0.8.2 course estimate clarification

The learner dashboard now labels its day count as time for currently published, unfinished lessons. It explains the daily-minute calculation and makes clear that this is not a Master-level proficiency forecast. A completed or empty course shows zero days.

## v0.8.1 visible admin release status

The admin dashboard now displays a release panel at the top with the live version, published lesson and vocabulary totals, and the distinction between learner writing feedback and scheduled AI content generation. The administrator account opens the admin dashboard only; to see the writing tutor in a lesson, sign in with a separate learner account. Installed apps may need to be closed and opened again to load the latest service worker.

Brahmastra Learning is an installable English and Hindi learning app with Beginner through Master lessons, writing and speaking practice, daily quizzes, weekly tests, general knowledge, practical skills, progress tracking and study reminders.

## Get started

Open **Find your starting level** on Home. Choose English or Hindi, take the 10-question check, or choose a level directly. Sign in with the same email on your phone and laptop to keep starting levels and learning progress in sync. Guest progress stays in the browser.

## Run locally

Use Node.js 24.

```sh
npm ci
npm run dev
```

The app starts in guest mode without a backend. Guest progress and reminder settings stay in the browser. Guest reminders run while the app is open. Gemini lesson voice requires a configured Supabase project and an internet connection to fetch audio. Recordings stay in the lesson tab. The new speaking activities use recording length and lesson-specific self-checks for feedback.

For installation, offline startup and device-notification testing, use the production build over localhost or HTTPS.

```sh
npm run build
npm run preview
```

## Connect Supabase

1. In a dedicated Supabase project, apply the [base migration](supabase/migrations/202612120001_learning.sql), [weekly review migration](supabase/migrations/202612130001_weekly_review.sql), and [content seed](supabase/seed.sql) in that order. Then apply the five editorial migrations in filename order so the studio imports the starter catalog. On an existing v0.4 production project apply the five `20261214000*` migrations in order. Regenerate the seed with `npm run seed:sql` after changing the starter content.
2. Set the Supabase Auth Site URL to the deployed Pages URL. The app accepts the default email link or a code from [the optional email template](supabase/templates/otp.html). For sign-ins beyond Supabase's built-in sender restrictions, configure custom SMTP with a verified sender.
3. Copy `.env.example` to `.env.local` and set the Supabase project URL and publishable key. Rebuild after changing frontend variables.
4. In the app, sign in and complete a lesson or quiz. Open the app on another device with the same email and check synced progress. Guest progress remains associated with the original guest browser profile.

The Supabase project stores profiles, reminder schedules, subscription records, lessons, GK articles, published questions, assignments, lesson completions and server-graded daily and weekly quiz results. Weekly tests start on Monday in the learner's timezone and keep the assignment and score across sessions. Starter questions also ship with guest mode for offline practice. Content Studio manages published questions and the quiz RPC only returns choices before submission.

## Content Studio

Sign in to the app with the account that will own content. A Supabase project owner grants the **Content Studio** role to that verified learner account once, in the SQL Editor. This role can change published lessons, articles, test questions and AI automation. It cannot read other learners' private data through the app.

```sql
insert into learning_private.content_admins(user_id)
select id from auth.users
where lower(email) = lower('replace-with-the-exact-admin-email')
  and email_confirmed_at is not null
on conflict do nothing;
```

Refresh the app and use **Admin** in the header. Save drafts, preview, publish and archive from the editor. When editing published content, **Save draft** keeps the currently published version visible. Use **History** to load a revision and publish it again. To pin a question, choose Daily Quiz or Weekly Test and enter a study date or a Monday. Questions become eligible on that date and can return in later quizzes of the same type. If more questions are scheduled than a category has slots, the quiz picks a subset. Online guest quizzes keep their published edition and use server grading. A quiz started using the bundled question bank can be graded offline.

Signed-in quiz selection keeps the five-question daily and eight-question weekly formats. It uses scheduled items first, prioritizes less recently assigned questions, uses the learner's saved starting level and rotates topics. Questions with old current-affairs event dates fall out of automatic selection. The approved bank stays available when AI generation is paused or fails.

### Deploy Gemini automation

1. Deploy the `editorial-ai` Supabase Edge Function from this source. It verifies content admins for manual generation and authenticates scheduled calls with a separate shared secret. The existing reminder function does not need a redeploy.
2. Set `GEMINI_API_KEY` in Supabase Edge Function secrets. Set `GEMINI_MODEL` if your Gemini account needs a different model with Google Search grounding and structured output support. Configure `APP_ORIGIN` as the GitHub Pages origin, without the repository path.
3. Store a random `EDITORIAL_CRON_SECRET` in the function secrets and the same value as `brahmastra_editorial_cron_secret` in Supabase Vault. In Vault also set `brahmastra_project_url` if it isn't already configured for reminders. Run [schedule-editorial.sql](supabase/schedule-editorial.sql).
4. In **Admin → Automation**, use **Generate drafts** to smoke-test the function and check the review queue. Then enable the daily schedule. Five manual runs per day and 24 questions per scheduled run limit generation volume. Enable automatic publishing to make scheduled English, Hindi, GK and sourced current affairs questions available without manual approval. Current affairs are checked against Gemini search citations and remain editable or archivable by an admin. AI can still be wrong, so periodically review published content and run history.

No Gemini key or Vault secret belongs in the browser build or repository. The frontend can be tested with `npm run build` and `npm run preview`.

## Enable scheduled Web Push

1. Generate a VAPID pair using `npx web-push generate-vapid-keys`. Configure the Supabase function secrets below through the Dashboard or CLI.

   | Secret | Value |
   | --- | --- |
   | `VAPID_PUBLIC_KEY` | VAPID public key |
   | `VAPID_PRIVATE_KEY` | VAPID private key |
   | `VAPID_SUBJECT` | A contact email as a `mailto:` URL |
   | `CRON_SHARED_SECRET` | A generated, random secret shared by Vault and the function |
   | `APP_ORIGIN` | The Pages scheme and host without the repository path or trailing slash |

   Set the frontend `VITE_WEB_PUSH_PUBLIC_KEY` to the same public VAPID key. Service-role, VAPID private key and cron secret belong only in backend settings.
2. Deploy the function from the linked project with `supabase functions deploy push-reminders --no-verify-jwt`. The function verifies Supabase user sessions for device tests and checks the shared secret for scheduler calls.
3. Enable Supabase Cron and pg_net. In Vault add `brahmastra_project_url` and `brahmastra_cron_secret`, then run [the scheduler setup](supabase/schedule-reminders.sql).
4. Open the production app, sign in and enable notifications on the current device. Send a test notification, then save a scheduled reminder to test delivery with the app closed. On iPhone or iPad, open the Home Screen app to enable push.

Push notifications follow the device’s delivery, Focus and sound settings. Exact clock-style alarms are a separate native-mobile feature.

## Deploy to GitHub Pages

1. Push this directory, including `.github/workflows/pages.yml`, to the new app repository’s `main` branch.
2. Under **Settings → Secrets and variables → Actions → Variables**, add `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_WEB_PUSH_PUBLIC_KEY`. With empty variables the workflow builds the guest app.
3. Under **Settings → Pages**, choose **GitHub Actions** as the source. Run the deployment workflow and open the URL reported in its deployment job.
4. Check installation from a supported mobile browser and laptop, the manifest and service worker, OTP sign-in, progress sync, device test and a scheduled reminder.

The build uses relative paths for project Pages URLs. Client-side navigation uses hash routes so deep links work without server rewrites.

Sources — [GitHub Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [Supabase email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless), [Supabase Edge Function scheduling](https://supabase.com/docs/guides/functions/schedule-functions).

## Admin account overview

Approved admins can open **Users & admins** to see account email, admin status, registration and last sign-in times, chosen language and counts of completed lessons and daily quizzes. The database function checks the content-admin role before returning user records. It has no browser-side service key.

### v0.7.1 admin and daily publishing

Approved content admins open a dedicated dashboard after sign-in and cannot enter the learner workspace in that session. The dashboard shows schedule state, recent runs, question coverage, current affairs count, editing controls and learner accounts. Sign-out remains available in the header. Admin access is still enforced by the database role and Edge Function; the separate UI does not grant access.

Daily generation uses the per-category quotas in Automation (maximum 24 questions/run). English and Hindi targets are allocated across levels with the least published coverage. Scheduled valid questions are published automatically when that setting is enabled; manual generations and lessons stay as drafts. Current affairs require a recent grounded source and event date; if sourcing or checks fail, the system uses the existing GK bank rather than inventing a current claim. The newest eligible current-affairs question gets the GK slot in daily and weekly quizzes. Publication is best effort: external Gemini availability and factual accuracy cannot be guaranteed, so admins should monitor run history and archive errors.

### v0.7.2 current affairs retry

If the daily run cannot publish a recent, cited current-affairs question, a second attempt runs once later that day. Both attempts require the daily automation and automatic publishing switches. The retry never inserts an unsourced claim; ordinary GK remains available. The dashboard displays the retry result. Gemini quota and rate limits (HTTP 429) can still prevent publication: check Google AI Studio usage or billing and the function logs when this happens. This release was observed receiving HTTP 429 during the live current-affairs test; no new current-affairs question was published in that test.

### v0.7.3 Gemini rate-limit reporting

Deploy the updated `editorial-ai` Edge Function to enable explicit HTTP 429 messages in Content Studio. A rate-limited grounding request stops immediately, saving the second Gemini call. The scheduled later attempt and approved GK bank remain available. When a scheduled run succeeds for some categories, it still saves those questions. This update requires no database migration.

After redeploying the function, open **Automation → Generate now**, choose **Questions → Current affairs**, and request one draft. A successful smoke test produces a draft with a source URL and an event date. Check **Recent generation runs** after the next scheduled run to confirm automatic publishing separately.

### v0.7.4 adaptive daily question publishing

For an existing v0.7.3 backend, apply `supabase/migrations/202612140009_adaptive_editorial.sql` after migration 008, then deploy the `editorial-ai` function from this archive. Deploy the frontend to see the new diagnostics. The production schedule and existing secrets are reused.

The scheduled run counts published inventory for daily and Sunday quizzes. The initial targets are 12 eligible questions per English or Hindi level in each quiz mode, 12 regular GK questions per mode, and one recent, cited Current Affairs question checked today. Both-mode questions can fill both targets. Future-scheduled items and questions seen on at least three of the last seven daily assignment dates or two of the last four weekly assignment periods do not count in the corresponding fresh inventory. Existing assignments and the approved quiz bank remain usable.

The four saved subject counts are now maximums per run. Zero disables the subject. When coverage is sufficient the system makes no Gemini request. Enable daily generation and automatic publishing in Automation to publish qualifying questions automatically. Manual generation still produces drafts. If a scheduled run saves fewer questions than requested, the scheduler can make one more attempt that day, at least 30 minutes after the first finishes. It recalculates coverage against newly published questions before calling Gemini. The Automation tab shows the run plan, published count and any quota or source-check failure. Paid Gemini grounding quota is still required when the configured model requires it.

### v0.8.0 AI tutor and growing course

Signed-in learners submit a 30–2000 character writing response for a published lesson. The `learning-tutor` Edge Function validates the user session, reserves a private attempt with a rolling daily limit, asks Gemini for a four-part rubric and specific revision advice, and saves the result in `lesson_attempts`. A passing attempt (at least 75/100 and 12/25 in each area) is required by `complete_lesson` before a new lesson progress entry is recorded. A failed response receives a new prompt for the same skill. This is formative AI feedback, not a verified proficiency certificate. Audio recording remains a self-review tool; it does not grade pronunciation or fluency. Gemini HTTP 429 can delay feedback, while reading and recording remain available.

Migrations 010–013 add the private attempts and RLS, course-gap planner, vocabulary bank and permissions. Deploy the `learning-tutor` and updated `editorial-ai` Edge Functions with `verify_jwt=false` because the functions validate bearer JWTs or scheduled secrets internally. `APP_ORIGIN`, `GEMINI_API_KEY` and existing Supabase service configuration stay in Function Secrets. The scheduled AI job uses the already enabled daily settings to request up to four missing English/Hindi lessons and up to four words, validates format and duplicates, and publishes accepted items. It prioritizes Beginner and Foundation coverage, reports the counts in Content Studio, and can be delayed by Gemini quota. Approved content and the 12 seed words remain available if generation fails. The course targets 10 published lessons per language and level and 40 vocabulary words per level; these are inventory targets, not evidence of learner mastery.


### Proficiency-based course progression

Apply migration `202612140027_proficiency_progression.sql` after migration 026, deploy the new `level-practice` Edge Function and the updated `editorial-ai` and `learning-planner` functions, then deploy the frontend. `level-practice` uses the existing `APP_ORIGIN`, `GEMINI_API_KEY`, Supabase service configuration and optional `GEMINI_WEEKLY_MODEL`; it validates bearer JWTs internally. No new secrets are required.

Each selected language starts at the learner’s entry level and advances independently through consecutive levels. New lessons can only come from its current unlocked level. A level passes with a passed writing assessment at 80%+, understandable speaking with pronunciation, fluency and content each 80%+, two different successful listening checks, and 80%+ in reading, grammar and vocabulary with at least five graded questions per skill. Recall-only weekly fallback questions do not prove these skills. Higher levels stay locked in the database as well as the UI; unfinished legacy assignments are repaired without removing completed history. Raising an existing starting level requires proficiency in the bands being skipped.

Home and Lessons show the level syllabus, completed lesson counts, locks and current skill gaps. Weak writing, speaking and listening link to accessible lesson practice. Weak reading, grammar and vocabulary get fresh five-question tests with explanations after submission. A failed test can be followed by a fresh test; successful tests improve the corresponding skill evidence. Questions and answer keys are private, grading is server-side and idempotent, each learner’s attempts are isolated, and generation is limited to 12 reservations per rolling day. Generation failures never award proficiency. AI-generated assessments remain formative and should be reviewed for accuracy.

The chosen duration (for example 90 study days) is a practice goal. It neither unlocks levels nor guarantees Master proficiency. Learners can advance earlier by passing the required skills and keep studying after the day goal if proficiency is incomplete. No complete fixed 90-day syllabus is fabricated in advance; newly published lessons extend the displayed syllabus within the level sequence.

Validation: run `npm ci && npm run build && npm test`. The Edge handler tests use mocked Supabase/Gemini boundaries. The SQL runner uses embedded PostgreSQL with lightweight auth/storage/cron stubs; it applies all business migrations unchanged. In a disposable seeded Supabase database with all migrations applied, run `tests/proficiency_progression.sql`, `tests/study_flow.sql`, `tests/optional_activity_skips.sql` and `tests/quiz_metadata.sql` as postgres. The progression regression covers duration-independent gates, sequential promotion, independent languages, settings and legacy-assignment bypasses, private keys, weak-skill retries, idempotent grading and learner isolation.
