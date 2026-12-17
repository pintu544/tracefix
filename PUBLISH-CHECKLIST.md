# TraceFix publish checklist (final prep, 17 Dec 2026)

Publish target: 27 Dec 2026 evening IST. Hard deadline: 28 Dec 2026 13:29 IST
(27 Dec 23:59 PST). Entry: DEV post from the official submission template,
tags `devchallenge, sentrychallenge`. One entry per person, 18+.
Nothing in this repo is published/filed yet.

## Ready (verified 17 Dec)
- [x] Draft sections match the live official template 1:1, incl. the
      "*This is a submission for...*" line (added 17 Dec; was missing).
- [x] Rules: traces must include model calls, tool calls, token usage;
      screenshots + write-up + demo (video or working link) required;
      AI use allowed (FAQ) — generated-voice narration disclosed in draft.
- [x] Numbers match `bench-summary.json` (17 Dec Nexus re-bench, router
      `auto`, served deepseek-v4p1-flash-1214-ultrafast all 27 calls):
      median 848 -> 477 tokens (-44%), prompt 580 -> 316, reads 6 -> 3
      (+3 cache hits), calls 6 -> 3, latency 9.4s -> 4.2s, verdicts
      18/18 both sides, per-run reduction about 44% each run. Raw calls:
      `bench-raw-2026-12-17.json`; 16 Dec glm bench kept historical only.
- [x] `npm test` 9/9 (incl. mock-transport gen_ai span + validity gates);
      deterministic `npm run bench` reproduces 781 -> 388 labelled estimates.
- [x] Repo public, description/topics/homepage set:
      https://github.com/pintu544/tracefix (HTTP 200 checked 17 Dec).
- [ ] Narration text updated to 17 Dec numbers; `demo/narration.mp3`
      still carries 16 Dec numbers - re-record and re-check <=3:00.
- [ ] Summary graphics STALE: all three `screenshots/tracefix-*.png`
      still show the 16 Dec glm bench (984 -> 569, -42%). Regenerate to
      17 Dec numbers (848 -> 477, -44%, served deepseek model) before
      publishing; `tracefix-bench.png` is the cover candidate only after
      regeneration (template: cover optional).
- [x] DRAFT slideshow rebuilt from fixed graphics, DRAFT footer burned in,
      gitignored — timing QA only, NOT submittable.

## Blocked — needs Pintu (in order)
1. ~~Fireworks 412 / fresh traced run~~ DONE 17 Dec via Nexus router
   `auto` within existing access (no billing cleared, no spend):
   848 -> 477 (-44%), served model recorded, conversation ids in
   `bench-summary.json`. Remaining from that change-together set:
   regenerate all three summary graphics + `demo/narration.mp3` to the
   17 Dec numbers before publishing.
2. **Real Sentry screenshots** per `SCREENSHOTS.md` — needs Pintu's signed-in
   Sentry session (or auth token + org/project slug added to Doppler by
   Pintu; never paste in chat). Agents overview, before/after waterfalls,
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
