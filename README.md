# Brahmastra Learning

An installable English and Hindi learning app with daily quizzes, general knowledge, practical skills, progress sync, and study reminders.

[Open the app](https://roushanbobdj1.github.io/brahmastra-learning/) · [Download the current source](./Brahmastra_Learning_Source_v0.2.zip)

## Sign in and reminders

Use the same email on each device. Open the link from the sign-in email to connect your progress. The deployed project uses Supabase’s built-in mail sender, which sends to organization team addresses only. Enable notifications under Settings on each device where you want a reminder.

## Development

Extract the source archive, open the `brahmastra-learning` directory, and run `npm ci` and `npm run dev` using Node.js 24. The included project README describes the database, email, and push setup. GitHub Actions builds the site using the repository’s public Supabase and Web Push variables.
