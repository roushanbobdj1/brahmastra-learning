# Math Speed Lab release

The arithmetic engine lives in `supabase/functions/_shared/math-engine.ts`. It has no Gemini or external API dependency. The browser and Edge Function must use the same engine revision.

## Production rollout (approval required)

1. Apply migration `20261220163000_math_game.sql` (additive, no changes to language progress).
2. Deploy Supabase Edge Function `math-game` with the shared engine. The gateway JWT switch is disabled deliberately; the function checks every user's bearer token via Auth before service-role operations.
3. Publish the frontend. Test signed-in English/Hindi rounds, cloud history, daily repeat XP, ranking opt-out, and offline fallback.
4. If rollback is needed, revert the frontend and leave the additive table intact to preserve math history. Do not delete learner records.

Offline/legacy scores remain device-only, never copied into ranked XP. Ranking is opt-in using the existing learning-plan leaderboard setting and shows pseudonyms only. The server validates the deterministic answer transcript, ownership, round limits, age, and server elapsed time; this is not a guarantee against automated solving. Local history displays the latest 500 entries; lifetime verified XP is returned independently. Daily challenge and rank periods use Asia/Kolkata.

## Round engine v3 repeat protection
Apply `content/release-audit/math-repeat-v3.sql` to the existing math schema before deploying the updated Edge Function, then publish the frontend. The version-specific RPC snapshots up to 1,000 recent question fingerprints from completed verified rounds; the snapshot remains immutable during grading. Older installed clients and in-flight rounds retain the v2 engine. Local practice tracks displayed questions and imports completed cloud history. Online verified history does not accept untrusted device-only history. Daily challenge deliberately remains the same for the day. The finite candidate pool has a deterministic least-recent fallback after bounded search; this is repeat reduction, not an unlimited unique-question guarantee. No learner rows are deleted.

## Need-based Gemini fallback
Apply `content/release-audit/math-api-fallback.sql` after the v3 repeat migration. Deploy math-game with math-engine, gemini-router and gemini-usage dependencies before publishing the frontend. Version 4 clients first probe deterministic questions; an anticipated repeat triggers at most one quota-routed request, up to one request per learner/hour and 20 across the project per rolling 24 hours. Rapid rounds probe the expected question count, not the full 200-question maximum. The model proposes integer operand recipes for the exhausted topic and level only, never answers, explanations or executable text. The engine independently validates, calculates, deduplicates and snapshots accepted recipes for replay. Existing v2/v3 clients and daily challenges retain their behavior. Provider errors, quota denial, invalid recipes, lack of key and offline play fall back to deterministic generation. No budget expansion or paid model change. Actual provider generation is not asserted until observed.
