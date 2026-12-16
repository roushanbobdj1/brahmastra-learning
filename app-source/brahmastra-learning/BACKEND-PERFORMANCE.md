# Backend capacity runbook

## Changes
- Practice resumes validate question-bank revision before rebuilding candidate sets. Existing attempts without a revision are validated once. A bank change or out-of-band item edit forces validation. All existing level/quality/answer rules remain in effect.
- Presence: one visible-tab request every 120–150 seconds, client and SQL write throttle 90 seconds, admin 5-minute online window. At 1,000 visible clients, steady heartbeat traffic is theoretically 6.7–8.3 requests/second instead of 16.7; tab resumes and reconnects add traffic.
- Home loads at most 80 current-level published vocabulary rows; games load eligible levels in 500-row keyset pages. Only explicit offline downloads load every level. Cache TTL is 10 minutes per scope.
- AI generation retains one worker and existing quotas; no-deficit inventory scans wait five minutes. Reminders retain 25-delivery batches and five concurrent sends; expiry cleanup is bounded.
- Start RPC limits: 60 practice starts and 30 placement starts per learner per minute. Guest editions coalesce concurrent cold-cache generation. Existing guest request validation remains in place. Per-IP gateway limits still need a provider-side rule; never trust a client-supplied IP.
- New indexes target recent attempts, reminder expiry, guest edition expiry and uncovered FK lookups.

## Monitor
Admin **Backend health** displays a five-minute database sample. Warnings: 75% of configured connections, at least three running queries over two seconds, or observed mean practice SQL over 500 ms after at least 20 calls. The mean is cumulative since statistics reset, not API p95. Warnings are also logged. A missing or stale sample is not healthy.
Use the [Supabase project dashboard](https://supabase.com/dashboard/project/qeedwvuunpunuocjhiyz) to monitor CPU, memory, API latency, 429/5xx and database connections. Configure external alerts in the monitoring provider once an alert recipient/channel is selected. Suggested investigation thresholds (sustained 5–10 minutes): CPU >70%, memory >80%, connections >75%, API errors >1%, p95 answer >1s or practice start >2s. Verify limits against the current plan before a paid upgrade.

## Load tests
Run GitHub Actions **Isolated learner database workloads**. Matrix: 100/250/500/1000 logical learners, 20 PostgreSQL pooled connections, auth/RLS simulation, real SQL migrations, practice start/resume/answer/finish, daily news, quiz and ranks, plus presence. Every operation reports p50, p95 and max including connection-pool wait. Any error fails that test. Run against disposable databases only; the loopback guard prevents production stress. This measures SQL workload under contention, not mobile/browser/network, Realtime, email, push delivery, or hosted CPU/memory. Use a representative staging dataset and sustained browser/API ramp test before claiming production user capacity. Do not translate a fixture's passing logical-user count into guaranteed concurrent production users.

## Deployment
Apply and verify the SQL migration before publishing the web build. Confirm sample generation, practice resume, learner history and restricted admin access. Compare error rates and latency with the prior baseline. If performance regresses, reduce traffic and investigate query plans; avoid dropping attempt data or restoring over live learner progress.
