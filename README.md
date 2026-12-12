# Brahmastra Learning

Brahmastra is an installable English and Hindi learning app with starter lessons, writing and speaking practice, daily quizzes, general knowledge, practical skills, and study reminders.

[Open the app](https://roushanbobdj1.github.io/brahmastra-learning/) · [Download the source](./Brahmastra_Learning_Source_v0.1.zip)

## Development

Extract the source archive and open the `brahmastra-learning` directory. Run `npm ci` and `npm run dev` using Node.js 24. The included project README describes the Supabase schema, email OTP setup, push function and scheduler.

## Production configuration

GitHub Actions builds the app from the checked-in source archive. Configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_WEB_PUSH_PUBLIC_KEY` in repository Actions variables after configuring the Supabase project. Until then the app uses a guest profile on each device, with reminders available while the app is open.
