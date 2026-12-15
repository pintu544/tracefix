# TraceFix — Sentry challenge entry (in progress)

**One line:** I traced my claim-checking agent with Sentry, found it re-reading the same source for every claim, cached it, and proved the before/after.

- Prior work credited: ClaimCheck (Cognizant lane). TraceFix adds the Sentry instrumentation + benchmark in-window.
- Harness (14 Dec 2026): deterministic checker, 6 claims / 3 sources. Before: 6 source reads, ~781 est. tokens. After (per-run cache): 3 reads + 3 cache hits, ~388 est. tokens, verdicts unchanged 6/6. Token counts are **estimates**; live-model run (21–23 Dec) replaces them before publishing.
- Traced run verified 14 Dec 2026: spans `invoke_agent claimcheck before-fix/after-fix` → `execute_tool read_source …` sent to Sentry (DSN via Doppler `SENTRY_DSN`, never committed).

## Reproduce
```bash
npm install
npm test
npm run bench          # untraced
SENTRY_DSN=... npm run bench:write   # traced + bench-summary.json
```

## Remaining (21–27 Dec)
1. Swap deterministic checker for live model call; rerun paired bench, commit real summary JSON.
2. Screenshots: Agents dashboard before/after, worst trace waterfall, indicted span, Conversations view (check no DSN/org slug visible).
3. Voiced demo ≤3 min (outline in top-picks pack).
4. DEV post with official template + #sentrychallenge, publish 27 Dec evening IST; hard deadline 28 Dec 13:29 IST.
5. Public repo: https://github.com/pintu544/tracefix
