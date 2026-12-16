# TraceFix — Sentry challenge entry (in progress)

**One line:** I traced my claim-checking agent with Sentry, found it re-reading the same source for every claim, cached it, and proved the before/after.

- Prior work credited: ClaimCheck (Cognizant lane). TraceFix adds the Sentry instrumentation + benchmark in-window.
- Traced runs verified in Sentry: spans `invoke_agent claimcheck before-fix/after-fix` → `execute_tool read_source …` → `chat …` (DSN via Doppler `SENTRY_DSN`, never committed).

## Live-model bench (16 Dec 2026, real numbers)

Paired bench, 3 runs, median reported. Model: `accounts/fireworks/models/glm-5p3` on Fireworks. Token counts are real provider usage from the API response, not estimates. Full per-run data: [`bench-summary.json`](bench-summary.json).

| Metric (median of 3) | Before fix | After fix |
|---|---:|---:|
| Source reads | 6 | 3 (+3 cache hits) |
| Model calls | 6 | 3 |
| Prompt tokens | 455 | 254 |
| Completion tokens | 529 | 315 |
| **Total tokens** | **984** | **569 (−42%)** |
| Model latency (summed) | 11.3 s | 6.1 s |
| Verdicts correct | 18/18 | 18/18 |

- **Before:** every claim re-reads its source (uncached) and makes its own model call with the source text in the prompt — 6 claims / 3 sources, so `src/pricing` is read and sent 4 times.
- **After:** per-run source cache + claims grouped by source, so each source is read once and sent to the model once; verdicts unchanged.
- Earlier deterministic-harness estimates (781 → 388 est. tokens) are superseded by the live numbers above.

## Reproduce
```bash
npm install
npm test
npm run bench          # deterministic harness, untraced
FIREWORKS_API_KEY=... npm run bench:live          # live model, untraced
FIREWORKS_API_KEY=... SENTRY_DSN=... npm run bench:live:write   # live + traced + bench-summary.json
```

## Remaining (22–27 Dec)
1. Screenshots: Agents dashboard before/after, worst trace waterfall, indicted span, Conversations view (check no DSN/org slug visible).
2. Voiced demo ≤3 min.
3. DEV post with official template + #sentrychallenge, publish 27 Dec evening IST; hard deadline 28 Dec 13:29 IST.
4. Public repo: https://github.com/pintu544/tracefix
