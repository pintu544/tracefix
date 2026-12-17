# TraceFix DEV post outline (draft 16 Dec, publish 27 Dec evening IST, due 28 Dec 13:29 IST)

Tag: #sentrychallenge · Official template: re-pull at filing and map sections 1:1.

## Title options (real number only)
- "Sentry traces showed my agent reading the same source 4 times — fixing it cut tokens 42%"
- "Same verdicts, 42% fewer tokens: tracing a claim-checking agent with Sentry"

## Sections
1. **What I Built** — ClaimCheck credited (prior work); TraceFix = Sentry Agent Tracing instrumentation + paired before/after bench in-window. 6 claims / 3 sources.
2. **Demo** — ≤3 min voiced video (23 Dec) + repo https://github.com/pintu544/tracefix
3. **Code** — init, span tree `invoke_agent` → `execute_tool read_source` → `chat`, conversation grouping, DSN via env (never shown).
4. **How I Traced** — model calls, tool calls, token usage spans; before-fix vs after-fix run naming.
5. **What Traces Showed** — `src/pricing` read+sent 4×; indicted span screenshot (real Sentry dashboard, 22 Dec).
6. **The Fix** — per-run source cache + claims grouped by source (diff snippet).
7. **Before/After** — live bench table: reads 6→3 (+3 cache hits), calls 6→3, prompt 455→254, total 984→569 (−42%), latency 11.3s→6.1s, verdicts 18/18 both. Median of 3 paired runs, Fireworks glm-5p3, real provider usage. Honest caveats: small synthetic claim set, completion-token variance, estimates superseded.
8. **Screenshots** — ready now: `screenshots/tracefix-bench.png`, `tracefix-spans.png` (labelled schematic), `tracefix-runs.png`. Still needed 22 Dec (signed-in Sentry): Agents dashboard before/after, worst trace waterfall, indicted span, Conversations view — check no DSN/org slug visible.
9. **Close** — credits, AI disclosure, synthetic-inputs privacy note.

## Remaining
- 22 Dec: real Sentry dashboard screenshots (login session).
- 23 Dec: voiced demo ≤3 min, map draft onto official template.
- 27 Dec evening IST: publish, test links logged-out.
