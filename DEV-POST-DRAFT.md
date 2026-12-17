<!--
DRAFT ONLY. Do not publish from this file as-is.
Prepared 17 Dec 2026 from DEV-POST-OUTLINE-2026-12-16.md and bench-summary.json.
Publish target: 27 Dec 2026 evening IST. Hard deadline: 28 Dec 2026 13:29 IST.
Before publishing:
  1. Re-pull the official DEV submission template and map these sections onto it 1:1.
  2. Replace every TODO below (demo video, real Sentry dashboard screenshots).
  3. Check screenshots show no DSN, org slug, or account email.
  4. Confirm the final traced run carries token-usage attributes on chat spans
     (see REVIEW-2026-12-17.md); if it does not, keep the wording in "How I traced".
  5. Test every link logged out after publishing.
Tag on DEV: #sentrychallenge
-->

---
title: "Sentry traces showed my agent reading the same source 4 times. Fixing it cut tokens 42%"
published: false
tags: sentrychallenge
---

# Sentry traces showed my agent reading the same source 4 times. Fixing it cut tokens 42%

My claim-checking agent had a quiet waste problem. Six claims went in, three sources should have covered them, and the agent still made six source reads, four of them the same pricing source, and six model calls. I only saw the pattern clearly after I traced the runs in Sentry. After a small cache and grouping change, the same six claims took three source reads and three model calls, total tokens dropped from a median of 984 to 569, and every verdict stayed correct.

This post is the trace, the fix, and the before/after numbers, including the parts that are weaker than they look.

## What I built

TraceFix is a small harness around the claim-checking idea from ClaimCheck, an earlier project of mine. ClaimCheck is prior work and I am crediting it as such. What I built for this challenge is the Sentry instrumentation, the paired before/after benchmark, and the fix the traces pointed at.

The setup is deliberately small and synthetic so the waste is easy to count:

- 6 claims to check, each tied to one source
- 3 sources in total: `src/pricing`, `src/limits`, and `src/sla`
- 4 of the 6 claims point at `src/pricing`

Two claims are false on purpose. "Pro plan costs $50/mo" and "Free tier allows 10 projects" should both come back unsupported, which gives the benchmark a way to catch a fix that saves tokens by getting answers wrong.

Code: https://github.com/pintu544/tracefix

## Demo

TODO: embed the voiced demo video here (3 minutes or less). Script: `DEMO-SCRIPT.md` in the repo. The video shows a live run, the Sentry span tree, the repeated `read_source src/pricing` and `chat` spans, the cache and grouping fix, and the after-fix run with the numbers table.

## How I traced it

I used `@sentry/node` with manual spans, because the agent loop is my own code and I wanted the span names to match the steps I was debugging. The DSN comes from an environment variable. It is not in the repo.

```js
import * as Sentry from "@sentry/node";

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    tracesSampleRate: 1.0,
    environment: "tracefix-live-bench",
  });
}
```

Each run gets one parent span, and the tool calls and model calls sit under it:

```js
async function span(op, name, fn) {
  return traced ? Sentry.startSpan({ op, name }, fn) : fn();
}

await span("invoke_agent", "claimcheck before-fix (live)", async () => {
  for (const t of TASKS) {
    const text = await span("execute_tool", `read_source ${t.source}`, () =>
      readSource(t.source),
    );
    const r = await span("chat", `chat ${MODEL}`, () =>
      modelVerdicts(text, [t.claim]),
    );
    // ...
  }
});
```

So a trace reads like this:

```text
invoke_agent claimcheck before-fix (live)
  execute_tool read_source src/pricing
  chat accounts/fireworks/models/glm-5p3
  execute_tool read_source src/pricing
  chat accounts/fireworks/models/glm-5p3
  ... (same pair again for every claim)
```

Naming the two versions `before-fix` and `after-fix` in the span name made the comparison in Sentry trivial. I did not have to remember which run was which, and neither will anyone reading the screenshots.

One honest note on token usage: the token counts in this post come from the model provider's usage field in the API response, recorded by the benchmark harness. The traces are what showed me the repeated work and where the time went. I am not claiming the dashboard computed the token savings for me.

TODO before publishing: the current code attaches no token-usage attributes to the `chat` spans. Either add `gen_ai.usage.*` attributes copied from the provider response and re-run the traced bench before screenshots, or keep the paragraph above exactly as written. Also verify in the real dashboard whether these manual spans appear in the Agents and Conversations views; if they do not, fix the span ops/attributes first and re-run.

## What the traces showed

The before-fix trace had the same pair of spans four times over: `read_source src/pricing`, then a `chat` call carrying that same pricing text in the prompt. The source text is one line. The agent read it, sent it to the model, threw it away, and did the whole thing again for the next claim about the same source.

Nothing was broken. Every verdict was right. That is exactly why this kind of waste survives code review: the output looks fine, and the cost only shows up when you look at the shape of the run.

TODO: insert real Sentry dashboard screenshots here.
- Agents dashboard, before-fix run
- Worst trace waterfall with the repeated `read_source src/pricing` spans visible
- The indicted span opened up
- Conversations view, if it shows something the waterfall does not
Check each image for DSN, org slug, and account email before uploading.

The repo also has three summary graphics under `screenshots/`. They are labelled summaries of the benchmark data. They are not dashboard screenshots and I will not present them as such.

## The fix

Two changes, both small.

First, a per-run source cache in the tool layer. The first read of a source stores the text, later claims about the same source hit the cache:

```js
export function makeTools({ cache = false } = {}) {
  const store = new Map();
  const stats = { toolCalls: 0, sourceReads: 0, cacheHits: 0, tokens: 0 };
  async function readSource(id) {
    stats.toolCalls++;
    if (cache && store.has(id)) {
      stats.cacheHits++;
      return store.get(id);
    }
    stats.sourceReads++;
    const text = SOURCES[id];
    if (!text) throw new Error(`unknown source ${id}`);
    if (cache) store.set(id, text);
    return text;
  }
  return { readSource, stats };
}
```

Second, claims are grouped by source before the model call, so each source text is sent to the model once with all of its claims in one prompt:

```js
const bySource = new Map();
for (const t of TASKS) {
  if (!bySource.has(t.source)) bySource.set(t.source, []);
  bySource.get(t.source).push(t);
}

for (const [source, tasks] of bySource) {
  let text;
  for (const _ of tasks) {
    text = await span("execute_tool", `read_source ${source}`, () =>
      readSource(source),
    );
  }
  const r = await span("chat", `chat ${MODEL}`, () =>
    modelVerdicts(text, tasks.map((t) => t.claim)),
  );
  // ...
}
```

Credit where it is due: the token saving comes from grouping, because the source text goes to the model once per source instead of once per claim. The cache only removes repeat reads. In this harness a read is an in-memory lookup, so the cache saves no tokens and no measurable time here. It would matter with real file or network reads, and the trace would show that in the `execute_tool` spans. In these traces the expensive repeated span is the `chat` call carrying the same source text.

The cache is per run, in memory, with no expiry. That is fine here because a run is short and the sources do not change mid-run. A long-lived agent reading sources that change would need a freshness rule, and that is a different design problem than the one the trace showed.

## Before and after

I ran the pair three times against a live model, `accounts/fireworks/models/glm-5p3` on Fireworks, at temperature 0. Token counts are the provider's reported usage. The table shows the median of the three runs for each metric. Full per-run data is in `bench-summary.json` in the repo.

| Metric (median of 3) | Before fix | After fix |
|---|---:|---:|
| Source reads | 6 | 3 (+3 cache hits) |
| Model calls | 6 | 3 |
| Prompt tokens | 455 | 254 |
| Completion tokens | 529 | 315 |
| Total tokens | 984 | 569 (-42%) |
| Model latency (summed) | 11.3 s | 6.1 s |
| Verdicts correct | 18/18 | 18/18 |

Per run, total tokens went 984 to 620, 979 to 569, and 1004 to 567, a reduction of 37% to 44% depending on the run. Each table row is that metric's own median, so rows can come from different runs. Verdicts were 6/6 in every run on both sides, including the two claims that should be rejected.

The prompt token drop is the part I trust most. Prompt tokens were identical in all three runs on each side (455 before, 254 after) because the prompts are deterministic. The source text simply stops being sent four times. Completion tokens moved around more, which is normal model variance, and they are part of why the headline number is 42% and not a rounder claim.

## Caveats

The claim set is tiny and synthetic. Six claims, three one-line sources, one model, three runs. This shows the mechanism and its size on this workload. It does not prove a 42% saving on a real agent with long documents, and I would not quote it that way.

Grouping claims by source also changes the prompt shape, not just the token count. One call now judges four claims at once instead of one claim per call. Verdicts held here, but on harder claims a grouped prompt could behave differently, and that needs its own test before anyone copies the pattern.

Latency is summed model time from the harness, not end-to-end wall clock, and three runs is too few to say much about latency anyway. I am reporting it because it moved in the same direction, not because 6.1 s is a promise.

An earlier version of this benchmark used a deterministic stand-in checker with estimated tokens (781 to 388). Those estimates are superseded by the live numbers above and I have left them out of the results on purpose.

## Reproduce it

```bash
npm install
npm test
npm run bench
```

`npm test` runs three tests covering the before behavior (6 reads, 0 cache hits), the after behavior (3 reads, 3 cache hits, verdicts unchanged), and the token direction in the deterministic harness. The tests cover that harness only. The live grouping path is checked by the bench runs recorded in `bench-summary.json`, not by unit tests. `npm run bench` runs that harness without a model key. The live benchmark needs `FIREWORKS_API_KEY`, and tracing needs `SENTRY_DSN`:

```bash
FIREWORKS_API_KEY=... SENTRY_DSN=... npm run bench:live:write
```

## Credits and disclosure

ClaimCheck, the claim-checking project this harness is based on, is my earlier work. The Sentry instrumentation, benchmark, and fix in TraceFix were built for this challenge. I used AI assistance while building and drafting, and I checked the numbers in this post against `bench-summary.json` and the test output before publishing. All claim and source inputs in the benchmark are synthetic. No user data was sent to Sentry or to the model provider.

TODO: adjust the AI disclosure line to match the official template wording if the template asks for one.
