# TraceFix — Sentry challenge entry (in progress)

**One line:** I traced my claim-checking agent with Sentry, found it re-reading the same source for every claim, cached it, and proved the before/after.

- Prior work credited: ClaimCheck (Cognizant lane). TraceFix adds the Sentry instrumentation + benchmark in-window.
- Traced runs verified in Sentry (16 Dec, bare span ops). 17 Dec: spans upgraded to Sentry `gen_ai` conventions — `gen_ai.invoke_agent` → `gen_ai.execute_tool` / `gen_ai.chat` with `gen_ai.usage.*` token attributes and per-run `gen_ai.conversation.id` — verified by a mock-transport test (`npm test` 4/4); fresh traced run + dashboard screenshots still pending (see `SCREENSHOTS.md`). DSN via Doppler `SENTRY_DSN`, never committed.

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
1. Fresh traced live run with gen_ai spans (Fireworks billing was suspended 16 Dec — confirm cleared, or re-bench on a decided alternative), then real Sentry screenshots per `SCREENSHOTS.md` (Agents overview, before/after waterfalls, chat-span usage, Conversations; check no DSN/org slug visible).
2. Final demo ≤3 min: narration recorded (`demo/narration.mp3`, 2:08, generated voice — AI allowed per challenge FAQ, disclose it); swap draft slides for dashboard capture.
3. DEV post mapped to official template (`DEV-POST-DRAFT.md`) + #sentrychallenge, publish 27 Dec evening IST; hard deadline 28 Dec 13:29 IST (27 Dec 23:59 PST).
4. Public repo: https://github.com/pintu544/tracefix
