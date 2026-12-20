# Beginner quality patch (2026-12-20)
Production data fix following the Level 1–100 live-bank audit. Apply beginner-quality-v1.sql through the production migration interface only after the owner approves release; it is not a generic bootstrap migration. It requires the audited existing bank, verifies every replacement slot, validates the new question/answer structures using the database validator, and atomically checks exactly 40 playable questions per language at all 100 levels.
 
- Replace 30 independently flagged Hindi items (11, 17, 2 in levels 1–3), preserving the original flagged rows and review history.
- Replace 40 additional early questions that introduced object/verb terminology, misleading noun definitions or unnecessarily complex construction; preserve the original formats.
- Correct 68 ambiguous English grammar instructions and one unnatural sentence by copying the corrected question and solution to a new bank ID.
- No learner progress, attempt snapshots, original bank rows or existing review outcomes are deleted. New rows are not marked independently reviewed. Owner-selected mode makes validated replacement slots playable.
- After application, run beginner-quality-v1-verify.sql. Expect 4,000 playable items per language, 100 levels, zero malformed or count mismatches, no targeted original wording.
- This is not a certification of full independent semantic review of 8,000 questions. Automatic structural checks do not prove semantic correctness; keep the independent review process separate. No paid AI API was used.
