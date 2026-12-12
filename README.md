# Brahmastra Learning

An installable English and Hindi learning app with five course levels, daily quizzes, weekly tests, practical skills, progress sync, and study reminders.

[Open the app](https://roushanbobdj1.github.io/brahmastra-learning/) · [Download the current source](./Brahmastra_Learning_Source_v0.5.zip)

## Sign in and practice

Use the same email on each device. Open the sign-in email link to connect your progress. Email delivery for general sign-ups requires a verified SMTP sender in Supabase. Enable notifications under Settings on each device where you want a reminder.

On Home, open **Find your starting level** and choose English or Hindi. Take the 10-question check or pick your level directly. Home recommends your next lesson, and Settings includes help for signing in, installing the app and setting reminders. Sign in on both devices to sync starting levels and progress.

Choose English or Hindi in Lessons. Intermediate, Advanced and Master lessons include recording prompts, timing feedback and self-review checklists. The eight-question Weekly Test refreshes each Monday in the learner's timezone, and signed-in learners can review their score on another device.

## Content Studio

Approved admins can use **Admin** in the app header to manage lessons, GK articles and the question bank, review Gemini drafts, schedule questions and track coverage. Instructions for the Supabase role and optional Gemini automation are in the source README.

## Development

Extract the source archive, open the `brahmastra-learning` directory, and run `npm ci` and `npm run dev` using Node.js 24. The included project README describes the database, email, and push setup. The [weekly review upgrade](./Brahmastra_Weekly_Review_Upgrade.sql) applies the new tables and lessons to an existing v0.2 database.
