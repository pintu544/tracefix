# TraceFix publish checklist (final prep 17 Dec, QA-updated 20 Dec 2026)

Publish target: 27 Dec 2026 evening IST. Hard deadline: 28 Dec 2026 13:29 IST
(27 Dec 23:59 PST). Entry: DEV post from the official submission template,
tags `devchallenge, sentrychallenge`. One entry per person, 18+.
Nothing in this repo is published/filed yet.

## Ready (verified 17 Dec, re-verified 20 Dec)
- [x] Draft sections match the live official template 1:1, incl. the
      "*This is a submission for...*" line (added 17 Dec; was missing).
- [x] Rules: traces must include model calls, tool calls, token usage;
      screenshots + write-up + demo (video or working link) required;
      AI use allowed (FAQ) — generated-voice narration disclosed in draft.
- [x] Numbers match `bench-summary.json` (17 Dec Nexus re-bench, router
      `auto`, served deepseek-v4p1-flash-1214-ultrafast all 27 calls):
      median 848 -> 477 tokens (-44%), prompt 580 -> 316, reads 6 -> 3
      (+3 cache hits), calls 6 -> 3, latency 9.4s -> 4.2s, verdicts
      18/18 both sides, per-run reduction 43.5-44.2% (43-44% each run). Raw calls:
      `bench-raw-2026-12-17.json`; 16 Dec glm bench kept historical only.
- [x] `npm test` 17/17 (20 Dec QA round: mock-transport invoke_agent/execute_tool spans + validity gates incl. strict verdict parsing, missing-usage refusal, median/run-count; live chat-span usage evidenced by traced bench, not unit tests). CI: .github/workflows/test.yml (npm ci + test + bench).
      deterministic `npm run bench` reproduces 781 -> 388 labelled estimates.
- [x] Repo public, description/topics/homepage set:
      https://github.com/pintu544/tracefix (HTTP 200 checked 17 Dec).
- [x] Narration re-recorded 17 Dec to the 17 Dec numbers
      (`demo/narration.mp3`, generated voice Brian/eleven_v3, disclosed;
      2:21, <=3:00) from `demo/narration.txt`.
- [x] Summary graphics regenerated 17 Dec to the 17 Dec bench
      (848 -> 477, -44%, served deepseek-v4p1-flash-1214-ultrafast via
      router `auto`) by `screenshots/make_graphics.py` reading
      `bench-summary.json`; `tracefix-bench.png` is the cover candidate
      (template: cover optional).
- [x] DRAFT slideshow rebuilt from fixed graphics, DRAFT footer burned in,
      gitignored — timing QA only, NOT submittable.

## QA round 20 Dec 2026 (Kiro claude-opus-5.5 review + probes)
- Draft honesty fix: saving decomposition added (pricing prompts 390 -> 126
  = all 264 prompt saving; limits/SLA identical both sides; most is 3 fewer
  calls' fixed overhead + reasoning, not 42-char source resends). Title,
  Bonus, latency wording (summed per-call wall time incl. network) fixed.
- Code guards: strict boolean verdict parsing (no Boolean() coercion / first
  bracket), missing/invalid usage refuses, router-path names refused, true
  median + positive-integer TRACEFIX_RUNS, identical-prompt-tokens note only
  when checked, Sentry flush failure refuses traced claim, untraced --write
  cannot overwrite traced summary, harness --write goes to
  bench-summary-harness.json, prototype-chain/unknown sources throw uncounted,
  harness checker whole-token numbers + no vacuous pass. Tests 9 -> 17.
- bench-summary.json / bench-raw-2026-12-17.json untouched (raw sums
  re-verified == summary per-run; 27 calls, one served model, all stop).

## Blocked — needs the maintainer (in order)
1. ~~Fireworks 412 / fresh traced run~~ DONE 17 Dec via Nexus router
   `auto` within existing access (no billing cleared, no spend):
   848 -> 477 (-44%), served model recorded, conversation ids in
   `bench-summary.json`. Graphics + narration regenerated to the 17 Dec
   numbers 17 Dec; DRAFT slideshow rebuilt (gitignored, timing QA only).
2. **Real Sentry screenshots** per `SCREENSHOTS.md` — needs the maintainer's signed-in
   Sentry session (or auth token + org/project slug added to Doppler by
   The maintainer; never paste in chat). Agents overview, before/after waterfalls,
   chat-span usage, Conversations. Check no DSN/org slug/email in frame.
3. **Final demo cut** <=3:00: swap schematic slides for dashboard capture,
   drop DRAFT footer, upload, test link logged out, embed in draft.
4. **Publish 27 Dec evening IST** from `DEV-POST-DRAFT.md` (strip the header
   comment + TODOs first), then test every link logged out.

## Do not
- Do not publish the DRAFT slideshow or present summary graphics/schematic
  as dashboard screenshots.
- Do not screenshot the old bare-op (pre-gen_ai) traces as final evidence.
- Do not quote 44% as a universal saving; caveats stay in the post.
- Do not name `auto` as a model; served model is deepseek-v4p1-flash-1214-ultrafast.
