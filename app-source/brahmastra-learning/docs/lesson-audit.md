# Brahmastra lesson audit and redesign

The audit covered all 36 published lessons in the production catalogue on 14 December 2026. Both languages have the same number of lessons at each level. The review matched each lesson’s task, explanation, examples and time estimate to the learner experience. This was a catalogue and implementation review. Learner comprehension and real session length need observation with learners.

## Level-by-level findings

| Level | English | Hindi | Main design change |
| --- | ---: | ---: | --- |
| Beginner | 4 | 4 | Teach one pattern at a time. Show where the words or vowel marks go, explain the worked example in plain language, and ask the learner to check one or two concrete features. The English lessons also offer optional Hindi explanations. |
| Foundation | 4 | 4 | Show how to complete a useful everyday task, such as asking a question or writing a short email. Include the exact pieces to check. In Hindi, short answers such as “बस कब आएगी?” can now be submitted as complete responses. |
| Intermediate | 4 | 4 | Give learners a repeatable sequence for summaries, interview stories, plan confirmations and formal requests. Work through an example with a different context so the learner can apply the pattern independently. |
| Advanced | 3 | 3 | Make the reasoning behind a strong answer visible. Each example shows how to connect a claim to evidence, explain the impact of feedback, or give a team a clear next action. |
| Master | 3 | 3 | Model how to handle competing needs, conflicting evidence and different audiences. Checks ask learners to preserve the facts, acknowledge limits, and make each audience’s next step clear. |

Twenty-five lessons had explanations under 140 characters, 16 had fewer than three existing example pairs, and 18 had no dedicated speaking prompt. Those are coverage signals. A short explanation can be appropriate when the skill is simple. Every published lesson now has a specific learning outcome, a method, an explained example and a writing check. Listening and speaking remain available for practice. The new example supplements the existing example pairs used for listening checks.

### Where the learner got stuck

In **Ask everyday questions**, the speaking control and the writing assessment both offered feedback, while **Submit assessment** appeared after the speaking section. The writing action now sits beside the answer box, where the app explains the 80% unlock rule. The Hindi lesson **सवाल पूछिए** asks for a single question and uses a model shorter than the old 30-character threshold. Five published model answers were under 30 characters. The UI, tutor and database now accept short nonblank answers and grade them against the task.

### How the daily time is used

The learner can choose 10, 15, 20, 30, 45 or 60 minutes. New assignments stay within that total in estimated required lesson time. A bilingual plan gives both languages a lesson when a pair fits. When only one can fit, the language assigned least recently gets priority among eligible lessons. For example, two 5-minute Beginner lessons can fit a 10-minute bilingual day. A 10-minute Master day can schedule one core lesson and favour the other language on the next eligible day.

The six Master lessons and two longer formal-writing lessons have a 10-minute estimate for the core explanation, worked example and written assessment. The original full estimates include room for additional practice. The dashboard shows the actual scheduled minutes alongside the learner’s selected target. Previously assigned lessons keep their recorded estimates and sequence.

The 36-lesson catalogue has three or four lessons per level and language. Longer targets can run out of fresh lessons, especially within one level. Lesson estimates should be checked by observing first-time learners completing representative tasks. The most useful checks are whether they can explain the pattern in their own words, follow the example with a changed detail, locate the writing assessment, and finish within their selected session.

## Rollout and checks

Apply `20261214130422_lesson_planning_and_short_answers.sql` and deploy the updated `learning-tutor` Edge Function before publishing the web build. The planner change applies to future assigned days. No changes to learner records are needed.

The current catalogue and its 36 worked examples are mapped in [lessonGuides.json](../src/lessonGuides.json). A guide matches its lesson’s assessment prompt so a later editorial rewrite can use the published lesson explanation until the guide is reviewed.
