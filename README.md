# TraceFix — Sentry challenge entry (in progress)

**One line:** I traced my claim-checking agent with Sentry, found it re-reading the same source for every claim, cached it, and proved the before/after.

- Prior work credited: ClaimCheck (Cognizant lane). TraceFix adds the Sentry instrumentation + benchmark in-window.
- Traced runs verified in Sentry (16 Dec, bare span ops). 17 Dec: spans upgraded to Sentry `gen_ai` conventions — `gen_ai.invoke_agent` → `gen_ai.execute_tool` / `gen_ai.chat` with `gen_ai.usage.*` token attributes and per-run `gen_ai.conversation.id` — verified by mock-transport tests (`npm test` 9/9); fresh traced Nexus re-bench run 17 Dec (below), dashboard screenshots still pending (see `SCREENSHOTS.md`). DSN via Doppler `SENTRY_DSN`, never committed.

## Live-model bench (17 Dec 2026, real numbers)

Paired bench, 3 runs, median reported. Requested the Fireworks Nexus router (`auto`); it served `deepseek-v4p1-flash-1214-ultrafast` for all 27 calls, recorded per run from each response (the bench refuses to write a mixed-model summary). Token counts are real provider usage from the API response, not estimates; completion tokens include reasoning tokens. Full per-run data: [`bench-summary.json`](bench-summary.json), raw per-call responses: [`bench-raw-2026-12-17.json`](bench-raw-2026-12-17.json). The earlier 16 Dec bench on `accounts/fireworks/models/glm-5p3` (984 → 569, −42%, pre-`gen_ai` traces) is preserved as [`bench-summary-glm-2026-12-16.json`](bench-summary-glm-2026-12-16.json) and is not the published bench.

| Metric (median of 3) | Before fix | After fix |
|---|---:|---:|
| Source reads | 6 | 3 (+3 cache hits) |
| Model calls | 6 | 3 |
| Prompt tokens | 580 | 316 |
| Completion tokens | 268 | 161 |
| **Total tokens** | **848** | **477 (−44%)** |
| Model latency (summed) | 9.4 s | 4.2 s |
| Verdicts correct | 18/18 | 18/18 |

- **Before:** every claim re-reads its source (uncached) and makes its own model call with the source text in the prompt — 6 claims / 3 sources, so `src/pricing` is read and sent 4 times.
- **After:** per-run source cache + claims grouped by source, so each source is read once and sent to the model once; verdicts unchanged.
- Earlier deterministic-harness estimates (781 → 388 est. tokens) are superseded by the live numbers above.

## Reproduce
```bash
npm install
npm test
npm run bench          # deterministic harness, untraced
TRACEFIX_MODEL=auto FIREWORKS_API_KEY=... npm run bench:live          # live model, untraced
TRACEFIX_MODEL=auto FIREWORKS_API_KEY=... SENTRY_DSN=... npm run bench:live:write   # live + traced + bench-summary.json
```

`TRACEFIX_MODEL=auto` is required to reproduce the 17 Dec Nexus bench above; the code default (`accounts/fireworks/models/glm-5p3`) is the 16 Dec historical route and will not reproduce these numbers (and 403s on a Nexus-plan key).

## Remaining (22–27 Dec)
1. Real Sentry screenshots from the 17 Dec traced Nexus run per `SCREENSHOTS.md` (conversation ids in `bench-summary.json`; Agents overview, before/after waterfalls, chat-span usage, Conversations; check no DSN/org slug visible). Summary graphics regenerated to the 17 Dec numbers 17 Dec (`screenshots/make_graphics.py`).
2. Final demo ≤3 min: narration text + audio on 17 Dec numbers (`demo/narration.mp3` re-recorded 17 Dec, 2:21, generated voice — AI allowed per challenge FAQ, disclose it); swap draft slides for dashboard capture.
3. DEV post mapped to official template (`DEV-POST-DRAFT.md`) + #sentrychallenge, publish 27 Dec evening IST; hard deadline 28 Dec 13:29 IST (27 Dec 23:59 PST).
4. Public repo: https://github.com/pintu544/tracefix
