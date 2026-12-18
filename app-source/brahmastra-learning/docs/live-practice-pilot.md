# Authenticated HTTP pilot — operator runbook

This runner is for a **dedicated isolated Supabase pilot** with the proposed release and retry migrations, complete reviewed or explicitly isolated fixture inventory, and 100 fresh disposable authenticated learners. The public production origin and known production project are explicitly denied. Synthetic fixture results do not establish real content readiness. Do not use genuine student profiles. The operator must prepare and clean up the accounts, provision the pilot's allowed access/gates under its own environment, and verify the pilot is isolated. The runner never creates users, enables release, reads private database tables, modifies a question bank, or uses a service role.

Prepare a local private JSON file with:
- origin: the exact HTTPS pilot API origin (no trailing slash).
- publishableKey: the pilot publishable or legacy anon key, never a service-role key.
- accounts: exactly 100 unique objects with id, email (dedicated pilot- prefix), accessToken (authenticated access JWT), language (en, hi, both, with all three represented), startLevel (positive integer, ready with its next level). Prior to the workload their initial level must have no attempts. Include representative ordinary/revision/mastery learners.
- keys: object indexed by every possible assigned question ID with correct and incorrect values compatible with answer_level's JSON value parameter. Use independently known answers; do not obtain keys from learner API payloads.
Do not commit this file, paste tokens into chat, or add it to logs. Store using restrictive file permissions, obtain fresh test tokens before execution, and revoke/clean up the dedicated users and their records immediately after the test.

Run the mock harness check from app directory:
```sh
node tests/level-live-http.test.mjs
```

For an authorized isolated live test only:
```sh
LEVEL_PILOT_CONFIRM=isolated-test-accounts-only \
LEVEL_PILOT_ALLOWED_ORIGIN=https://your-isolated-pilot.supabase.co \
LEVEL_PILOT_CONFIG=/private/pilot-config.json \
node tests/level-live-http.mjs
```
The runner validates identity before beginning attempts; the 100 concurrent journeys exercise cross-user denial, 20-item formats and bilingual balance, three attempts with no repetition, answer idempotence, two failed attempts and a passing third, progression to the next level. It logs aggregated counts and measured HTTP p50/p95/max; 100 success with zero correctness, security and HTTP errors is required. Operator should record the exact deployment/bank hash, verify cleanup and agree latency criteria separately. This tests authenticated test accounts, not a real-student pedagogical pilot.

Local mock response test passed for 100 mock identities and 6,000 answer calls, plus ownership and credential guards, at time of authoring. No actual HTTP workload against Supabase has been completed; production queries previously timed out. Public release remains paused until actual live results and the full reviewed content bank are independently validated.
