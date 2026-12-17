# Authored English practice bank — draft batches

**Latest status:** [Coverage batch](coverage/README.md) adds 4,970 rule-composed draft questions across Levels 4–500, preserving the original 180. Total: 5,150, all 500 levels covered. All are unpublished. The remainder of this document describes the original first batch only.

The target is 31,100 English questions across levels 1–500: 60 per normal level,
80 per revision checkpoint, 100 per mastery checkpoint. This batch contains
**180** original author-written question records, 60 per level for levels 1–3,
and three short English lessons. No Gemini API, name/number expansion, fixtures,
or Hindi question generation was used. The source is plain text to make
question-by-question review practical; rules and examples are shared only where
the lesson concept is the same. Explanations identify the specific correct
answer in each item; methods combine the concept-specific steps and the
item-specific reasoning.

| Level | Objective | Draft questions | Disjoint 20-question sets |
|---|---|---:|---:|
| 1 | Identify common and proper nouns in short Class 5 sentences | 60 | 3 |
| 2 | Distinguish general names and specific names in context | 60 | 3 |
| 3 | Apply noun rules to labels, signs, captions and statements | 60 | 3 |

Each group of 20 contains four MCQs, three fills, two error spotting,
two corrections, two arrangements, two vocabulary, one matching, one
transformation, two readings and one constrained sentence creation exercise.

## Status and reproducibility

Run from the application directory:

```sh
node content/english/build-bank.mjs /tmp/english-draft
node content/english/check-bank.mjs
```

The first command emits full machine-readable question/solution pairs including
rule, usage, method, note, two extra examples, common mistake and trick, plus a
manifest. The second runs against the actual SQL shape, scope and grading
functions in a disposable PGlite database. It checks the format mix and
normalized duplicate prompts and reports lexical similarity suspects. Such
checks cannot establish semantic originality or educational quality.

- Generated: 180
- Rejected from this final batch by the automated structural checks: 0
- Independent editorial reviews completed: 0
- Approved/validated for learner use: 0
- Published in production: 0
- Remaining to author: 30,920 (levels 4–500).
- Remaining independent review: all 31,100 target items.

These are **drafts, not a published bank**. No live database write or release
switch is included. Before importing into a learner bank, independently review
each prompt, answer, distractor, lesson, example and reasoning, including
semantic similarity (especially name/number substitutions), difficulty and
curriculum coverage; assign reviewed semantic keys only after this check.
Do not convert these drafts to reviewed rows through a bulk flag update.

Limitations: sentence construction is deliberately constrained to an explicit
word sequence because the existing grader accepts a fixed answer/variants, not
unrestricted original sentences. Extra examples/notes are concept-level and
should also be reviewed against each item. The three sets establish the bank's
capacity for fresh attempts; the runtime currently avoids the immediately
prior attempt, not every historical attempt. Implement and test the full
three-fresh-attempt policy before enabling the path. Full English/Hindi bank,
all remaining levels, semantic editorial review, production migration and
live load tests are still pending.

The associated additive migration allows capitalization-sensitive choices
and typed answers for the new level path (legacy grading stays unchanged),
and returns the learning note in answer feedback including weak revision.
