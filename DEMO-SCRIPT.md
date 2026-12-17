# TraceFix demo script (voiced, 3 minutes or less)

Status 17 Dec 2026: narration text updated to the 17 Dec Nexus re-bench; recorded `demo/narration.mp3` still carries the old 16 Dec numbers and MUST be re-recorded before the final cut. Final video NOT recorded.
Challenge rules checked 17 Dec on the official DEV challenge page: "Can I
use AI? Use of AI is allowed as long as all other rules are followed." No
AI-voice ban found; a demo is "a video or a working link". Narration is a
generated voice (ElevenLabs, `demo/narration.mp3`, 2:08, text in
`demo/narration.txt`) and must be disclosed as such in the post. A labelled
draft slideshow (`demo/tracefix-demo-draft.mp4`, gitignored, built by
`demo/build_draft.py`) exists for timing QA only - final cut must replace
the schematic slides with real Sentry dashboard capture (SCREENSHOTS.md)
and drop the DRAFT footer. If Pintu prefers his own voice, re-record from
demo/narration.txt; timing already fits.

Recorded narration is 2:08 (339 words); section times below are scaled to the recorded audio by paragraph word count, not estimates.
Every number below comes from `bench-summary.json` (median of 3 paired runs,
Fireworks Nexus router `auto`, served `deepseek-v4p1-flash-1214-ultrafast` for all 27 calls, real provider usage). Do not improvise new numbers.

## Shot list and narration

### 0:00-0:15 Hook (bench summary graphic: `screenshots/tracefix-bench.png`)

On screen: title graphic, then the numbers table.

Narration: "My claim-checking agent was reading the same source four times
and calling the model six times for six claims. Sentry traces showed me the
pattern. After the fix, tokens dropped 44 percent and every verdict stayed
correct. Here is how."

### 0:15-0:39 The setup (repo README, then `src/agent.js` TASKS)

On screen: README one-liner, scroll to the six claims and three sources.
Highlight the four claims pointing at `src/pricing`.

Narration: "The setup is small on purpose. Six claims, three sources, and
four of the claims point at the same pricing source. Two claims are false on
purpose, so the benchmark catches a fix that saves tokens by getting answers
wrong. The claim-checking idea comes from my earlier project, ClaimCheck.
The tracing and the fix are what I built for this challenge."

### 0:39-1:02 The trace (real Sentry dashboard, before-fix run)

On screen: Agents dashboard, open the before-fix trace, expand the waterfall.
Zoom on the repeated `read_source src/pricing` spans and the `chat` spans
after each one. No DSN, org slug, or email visible in frame.

Narration: "Each run is one invoke_agent span with the tool calls and model
calls under it. Look at the before-fix trace: read the pricing source, call
the model, read the same pricing source, call the model. Four times. Nothing
was broken, every verdict was right, which is why this waste survives code
review. The trace is where it becomes obvious."

### 1:02-1:25 The fix (`src/agent.js` makeTools, then `src/live-bench.js` grouping)

On screen: cache code, then the group-by-source loop. Keep each snippet on
screen long enough to read the function name and the cache check.

Narration: "The fix is two small changes. A per-run cache in the tool layer,
so repeat claims about a source hit memory instead of re-reading it. And
claims grouped by source, so each source text goes to the model once with
all of its claims in one prompt. Grouping is what cuts the tokens. The
cache removes repeat reads, which would matter with real file or network
reads."

### 1:25-1:53 After-fix run and numbers (Sentry after-fix trace, then bench table)

On screen: after-fix trace waterfall, then `screenshots/tracefix-bench.png`
or the README table. Then `screenshots/tracefix-runs.png` briefly.

Narration: "After the fix: three source reads with three cache hits, three
model calls instead of six. Median total tokens across three paired runs on
a live model went from 848 to 477. Prompt tokens fell from 580 to 316, and
that part is deterministic. Verdicts stayed 18 out of 18 on both sides.
Latency also dropped, from 9.4 to 4.2 seconds of summed model time, though
three runs is too few to promise that number."

### 1:53-2:08 Caveats and close (repo page)

On screen: GitHub repo, README reproduce commands.

Narration: "Honest limits: six synthetic claims, one model, three runs. This
proves the mechanism on this workload, not a 44 percent saving everywhere.
Code, benchmark data, and tests are in the repo. Link is in the post."

On-screen caption at 1:25 (narration unchanged): "6 read calls, 3 served from cache".
Final cut may extend to about 2:25 with dashboard dwell time; video length
need not equal narration length, cap is 3:00. Pre-open the before-fix trace
in a second tab so the 0:39-1:02 slot is not spent navigating.

End card: repo URL https://github.com/pintu544/tracefix and #sentrychallenge.

## Recording checklist

- [ ] Real Sentry dashboard open on before-fix and after-fix runs (not the
      schematic graphic; `screenshots/tracefix-spans.png` is a labelled
      schematic and must not be shown as a dashboard screenshot)
- [ ] Browser zoom set so span names are readable at 1080p
- [ ] No DSN, org slug, account email, or API key visible in any frame
- [ ] Terminal commands pre-run; no live typing of secrets
- [x] Voice rule checked 17 Dec: AI allowed, no AI-voice ban found; disclose generated voice in post
- [ ] Final cut 3:00 or under, numbers re-checked against bench-summary.json
- [ ] Upload, then test the video link logged out before putting it in the post
