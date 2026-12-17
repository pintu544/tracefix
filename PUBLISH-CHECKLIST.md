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
- [x] Numbers match `bench-summary.json`: median 984 -> 569 tokens (-42%),
      prompt 455 -> 254, reads 6 -> 3 (+3 cache hits), calls 6 -> 3,
      latency 11.3s -> 6.1s, verdicts 18/18 both sides, per-run spread 37-44%.
- [x] `npm test` 4/4 (incl. mock-transport gen_ai span test);
      deterministic `npm run bench` reproduces 781 -> 388 labelled estimates.
- [x] Repo public, description/topics/homepage set:
      https://github.com/pintu544/tracefix (HTTP 200 checked 17 Dec).
- [x] Narration `demo/narration.mp3` 2:08 (339 words, inside any 3-min demo
      cap); `DEMO-SCRIPT.md` section times rescaled to the recording.
- [x] Summary graphics fixed: runs footer de-duplicated; spans schematic
      regenerated with gen_ai ops and the accurate after-fix tree
      (6 execute_tool spans, 3 cache hits). `tracefix-bench.png` is the
      cover-image candidate (template: cover optional).
- [x] DRAFT slideshow rebuilt from fixed graphics, DRAFT footer burned in,
      gitignored — timing QA only, NOT submittable.

## Blocked — needs Pintu (in order)
1. **Fireworks 412 confirm:** account was suspended 16 Dec. Confirm billing
   cleared, or decide a model/provider change (then re-bench + update every
   number/graphic honestly). No spend authorised in prep.
2. **Fresh traced live run** with current gen_ai code so screenshots show
   `gen_ai.usage.*`; save printed conversation ids; update table/graphics
   if numbers move. If any median changes, regenerate `demo/narration.mp3`
   from updated `narration.txt` and re-check the 37-44% spread line. If the
   provider/model changes, title %, hook, table, caveats, demo script,
   narration and all three graphics change together, or not at all. Keys from Doppler/env only, never on a shared screen.
3. **Real Sentry screenshots** per `SCREENSHOTS.md` — needs Pintu's signed-in
   Sentry session (or auth token + org/project slug added to Doppler by
   Pintu; never paste in chat). Agents overview, before/after waterfalls,
   chat-span usage, Conversations. Check no DSN/org slug/email in frame.
4. **Final demo cut** <=3:00: swap schematic slides for dashboard capture,
   drop DRAFT footer, upload, test link logged out, embed in draft.
5. **Publish 27 Dec evening IST** from `DEV-POST-DRAFT.md` (strip the header
   comment + TODOs first), then test every link logged out.

## Do not
- Do not publish the DRAFT slideshow or present summary graphics/schematic
  as dashboard screenshots.
- Do not screenshot the old bare-op (pre-gen_ai) traces as final evidence.
- Do not quote 42% as a universal saving; caveats stay in the post.
