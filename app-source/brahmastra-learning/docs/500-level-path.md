# 500 level practice path

This path is implemented but closed by default. The migration creates metadata
for levels 1–500 and no questions. The UI switches to it only when
`VITE_LEVEL_PATH_ENABLED=true` is set at build time. Do not enable that flag
until level 1 has 20 reviewed questions in each supported language. The
new home, progress and practice screens use `level_overview` when enabled.

Levels 1–100 are Beginner, 101–200 Foundation, 201–300 Intermediate,
301–400 Advanced, and 401–500 Master. Beginner starts with class 3–4
material. A future curriculum editor must increase difficulty within each
100-level category and include grammar and varied question formats.

Every level uses 20 questions. English and Hindi use 20 in that language;
Both uses 10 of each. Passing requires 18/20, and Both additionally requires
9/10 per language. A failed attempt keeps its question IDs on retry while
changing order and option placement. There is no daily progression cap for
ready levels. Changing language applies after completing the current level.

Master Plus begins at 501. The editorial worker calls
`create_master_plus_level()` at most once per UTC day, assigns and reviews
20 questions per language, then calls `publish_level(level_number)`. A level
cannot be published with an incomplete reviewed bank. The learner can only
begin published levels; one new Master Plus level is available per day when
content has been prepared. No automatic generation worker is enabled.

The old 150-step practice remains active until rollout. Its progress cannot
be mapped automatically because the curricula have different level numbers.
Plan a learner-facing transition before enabling the new path.
