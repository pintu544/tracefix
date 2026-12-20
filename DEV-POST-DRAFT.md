<!--
DRAFT ONLY. Do not publish from this file as-is.
Prepared 17 Dec 2026 from DEV-POST-OUTLINE-2026-12-16.md and bench-summary.json.
Publish target: 27 Dec 2026 evening IST. Hard deadline: 28 Dec 2026 13:29 IST.
Before publishing:
  1. Sections re-verified 17 Dec against the live official template (submission
     line + What I Built / Demo / Code / How I Traced My Agent with Sentry /
     What the Traces Showed / Traces and Screenshots / Bonus; tags
     devchallenge, sentrychallenge). Cover image is optional in the template;
     screenshots/tracefix-bench.png (1600x900, regenerated 17 Dec to the
     Nexus re-bench numbers) is the cover candidate.
     Template asks for no AI-disclosure wording; FAQ says AI use is allowed,
     so the disclosure below is voluntary and stays.
  2. Replace every TODO below (demo video, real Sentry dashboard screenshots).
  3. Check screenshots show no DSN, org slug, or account email.
  4. gen_ai.* ops + gen_ai.usage.* attributes implemented 17 Dec (tests 17/17
     after the 20 Dec QA round; mock-transport test covers invoke_agent +
     execute_tool spans, not the live chat span — see Code section).
     Traced Nexus re-bench DONE 17 Dec (router `auto`, served
     deepseek-v4p1-flash-1214-ultrafast, 848 -> 477, -44%); no billing
     cleared, no spend. Graphics + narration audio regenerated to the
     17 Dec numbers 17 Dec.
  5. Add a Conversations-view finding to Bonus only if the final run shows one.
  6. Test every link logged out after publishing.
Tags: devchallenge, sentrychallenge (front matter)
-->

---
title: "Sentry traces showed my agent making 6 model calls for 3 sources. Grouping them cut tokens 44%"
published: false
tags: devchallenge, sentrychallenge
---

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)*

My claim-checking agent had a quiet waste problem. Six claims went in, three sources should have covered them, and the agent still made six source reads, four of them the same pricing source, and six model calls. I set up a small synthetic workload where that kind of repeat work could hide, then used Sentry traces to see exactly where it landed and what it cost. After a small cache and grouping change, the same six claims took three source reads and three model calls, total tokens dropped from a median of 848 to 477, and every verdict stayed correct.

This post is the trace, the fix, and the before/after numbers, including the parts that are weaker than they look.

## What I Built

TraceFix is a small harness around the claim-checking idea from ClaimCheck, an earlier project of mine. ClaimCheck is prior work and I am crediting it as such. What I built for this challenge is the Sentry instrumentation, the paired before/after benchmark, and the fix the traces pointed at. It is for anyone running a tool-calling agent who suspects repeat work is hiding in a correct-looking output. The harness is plain Node.js (no agent framework) with `@sentry/node` manual spans; the live benchmark calls the Fireworks Nexus router (`auto`) at temperature 0; the router served `deepseek-v4p1-flash-1214-ultrafast` for all 27 calls in this bench, recorded per run in `bench-summary.json` (raw per-call responses in `bench-raw-2026-12-17.json`).

The setup is deliberately small and synthetic so the waste is easy to count:

- 6 claims to check, each tied to one source
- 3 sources in total: `src/pricing`, `src/limits`, and `src/sla`
- 4 of the 6 claims point at `src/pricing`

Two claims are false on purpose. "Pro plan costs $50/mo" and "Free tier allows 10 projects" should both come back unsupported, which gives the benchmark a way to catch a fix that saves tokens by getting answers wrong.


## Demo

TODO: embed the final demo video here (3 minutes or less; narration recorded at 2:21). Script: `DEMO-SCRIPT.md` in the repo. The video shows a live run, the Sentry span tree, the repeated `read_source src/pricing` and `chat` spans, the cache and grouping fix, and the after-fix run with the numbers table.

The narration is a generated voice, disclosed here; the numbers it reads are the benchmark numbers below.

## Code

https://github.com/pintu544/tracefix

```bash
npm install
npm test
npm run bench
```

`npm test` runs seventeen tests: the before behavior (6 reads, 0 cache hits), the after behavior (3 reads, 3 cache hits, verdicts unchanged), the token direction in the deterministic harness, a mock-transport test asserting the traced harness run emits `gen_ai.invoke_agent` / `gen_ai.execute_tool` spans with conversation and tool attributes, and validity-gate tests (served-model recording, router-name and truncated-reply refusal, mixed-model refusal, strict boolean verdict parsing, missing-usage refusal, true median and run-count validation). The live grouping path and the `gen_ai.chat` usage attributes are checked by the bench runs recorded in `bench-summary.json`, not by unit tests. `npm run bench` runs the deterministic harness without a model key. The live benchmark needs `FIREWORKS_API_KEY`, and tracing needs `SENTRY_DSN`:

```bash
TRACEFIX_MODEL=auto FIREWORKS_API_KEY=... SENTRY_DSN=... npm run bench:live:write
```

## How I Traced My Agent with Sentry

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

Each run gets one parent span, and the tool calls and model calls sit under it. The spans follow Sentry's `gen_ai` conventions, because the Agents dashboards key on those ops and attributes:

```js
await Sentry.startSpan(
  {
    op: "gen_ai.invoke_agent",
    name: "invoke_agent claimcheck before-fix (live)",
    attributes: {
      "gen_ai.operation.name": "invoke_agent",
      "gen_ai.agent.name": "claimcheck-before-fix",
      "gen_ai.conversation.id": conversationId,
      "gen_ai.request.model": MODEL,
    },
  },
  async (span) => {
    // per claim: a gen_ai.execute_tool span for read_source, then a
    // gen_ai.chat span for the model call, with usage copied from the
    // provider response onto the chat span:
    chatSpan.setAttributes({
      "gen_ai.usage.input_tokens": r.promptTokens,
      "gen_ai.usage.output_tokens": r.completionTokens,
      "gen_ai.usage.total_tokens": r.promptTokens + r.completionTokens,
    });
  },
);
```

So a trace reads like this:

```text
gen_ai.invoke_agent  invoke_agent claimcheck before-fix (live)
  gen_ai.execute_tool  execute_tool read_source   (src/pricing)
  gen_ai.chat          chat auto  (gen_ai.response.model: deepseek-v4p1-flash-1214-ultrafast)
  gen_ai.execute_tool  execute_tool read_source   (src/pricing again)
  gen_ai.chat          chat auto  (gen_ai.response.model: deepseek-v4p1-flash-1214-ultrafast)
  ... (same pair again for every claim)
```

Naming the two versions `before-fix` and `after-fix` in the agent name made the comparison in Sentry trivial. I did not have to remember which run was which, and neither will anyone reading the screenshots. Each run also gets its own `gen_ai.conversation.id`, printed by the bench, so the exact run is findable in the Conversations view.

One honest note on token usage: the token counts in this post come from the model provider's usage field in the API response. The harness copies them onto the `gen_ai.chat` spans as `gen_ai.usage.*` attributes and totals them on the agent span, so Sentry shows the same numbers the benchmark recorded. I am not claiming the dashboard computed the token savings for me; it showed me the repeated work and where the tokens went.

TODO before publishing: numbers below are from the 17 Dec traced Nexus re-bench (`bench-summary.json` + `bench-raw-2026-12-17.json`); the 16 Dec glm-5p3 bench is preserved as a labelled historical artifact only. Summary graphics and narration audio were regenerated to these numbers 17 Dec. Still take real dashboard screenshots from the 17 Dec conversation ids, and verify the runs appear in Dashboards -> AI Agents and in Conversations; do not publish screenshots of the old bare-op spans.

## What the Traces Showed

The before-fix trace had the same pair of spans four times over: `read_source src/pricing`, then a `chat` call carrying that same pricing text in the prompt. The source text is one line. The agent read it, sent it to the model, threw it away, and did the whole thing again for the next claim about the same source.

Nothing was broken. Every verdict was right. That is exactly why this kind of waste survives code review: the output looks fine, and the cost only shows up when you look at the shape of the run.

### How I fixed it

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
    if (!Object.hasOwn(SOURCES, id)) throw new Error(`unknown source ${id}`);
    stats.sourceReads++;
    const text = SOURCES[id];
    stats.tokens += Math.ceil(text.length / 4) + 120; // estimate, harness only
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
    text = await ctx.readTool(readSource, stats, source);
  }
  const r = await ctx.chat(text, tasks.map((t) => t.claim));
  // ...
}
```

Credit where it is due: the token saving comes from grouping, and mostly not from the source text itself. The pricing source is 42 characters, yet each single-claim pricing call cost 97-98 prompt tokens, and the grouped four-claim call cost 126. Most of a call's prompt is the fixed instruction text and the claim, and each call also produces its own reasoning completion. Removing three calls removes three copies of that fixed overhead and three reasoning completions; not resending the 42-character source three extra times is the smaller part. The cache only removes repeat reads. In this harness a read is an in-memory lookup, so the cache saves no tokens and no measurable time here. It would matter with real file or network reads, and the trace would show that in the `execute_tool` spans. In these traces the expensive repeated span is the whole `chat` call, not the read and not mainly the source bytes inside it. One implementation note: in the after-fix run the bench still calls the read tool once per claim, so the cache path is exercised and visible in the trace as `tracefix.cache_hit` spans; grouping alone would need only three reads and no cache.

The cache is per run, in memory, with no expiry. That is fine here because a run is short and the sources do not change mid-run. A long-lived agent reading sources that change would need a freshness rule, and that is a different design problem than the one the trace showed.

### Before and after

I ran the pair three times against a live model via the Fireworks Nexus router (`auto`) at temperature 0. The router served `deepseek-v4p1-flash-1214-ultrafast` for every one of the 27 calls; the bench records the served model from each response and refuses to write a summary if calls were served by different models. A router can serve a different model tomorrow — the before/after comparison here is valid because both variants were served by the same model in this run. Token counts are the provider's reported usage, and completion tokens include the model's reasoning tokens. The table shows the median of the three runs for each metric. Full per-run data is in `bench-summary.json` in the repo.

| Metric (median of 3) | Before fix | After fix |
|---|---:|---:|
| Source reads | 6 | 3 (+3 cache hits) |
| Model calls | 6 | 3 |
| Prompt tokens | 580 | 316 |
| Completion tokens | 268 | 161 |
| Total tokens | 848 | 477 (-44%) |
| Summed model-call latency | 9.4 s | 4.2 s |
| Verdicts correct | 18/18 | 18/18 |

Per run, total tokens went 848 to 477, 840 to 475, and 854 to 477, a reduction of 43-44% in every run (43.8%, 43.5%, and 44.2%). Each table row is that metric's own median, so rows can come from different runs. Verdicts were 6/6 in every run on both sides, including the two claims that should be rejected.

The prompt token drop is the part I trust most. Prompt tokens were identical in all three runs on each side (580 before, 316 after) because the prompts are deterministic. All 264 saved prompt tokens come from the pricing claims: four single-claim calls at 390 prompt tokens in total became one grouped call at 126, while the limits and SLA calls cost exactly the same on both sides (96 and 94). And as noted above, most of that 264 is fixed per-call overhead disappearing with the three removed calls, not the 42-character source. Completion tokens moved around more, which is normal model variance, and they are part of why the headline number is 44% and not a rounder claim.

### Caveats

The claim set is tiny and synthetic. Six claims, three one-line sources, one model, three runs. This shows the mechanism and its size on this workload. It does not prove a 44% saving on a real agent with long documents, and I would not quote it that way.

Grouping claims by source also changes the prompt shape, not just the token count. One call now judges four claims at once instead of one claim per call. Verdicts held here, but on harder claims a grouped prompt could behave differently, and that needs its own test before anyone copies the pattern.

Latency is the summed wall time of the model calls as measured by the harness (fetch included, so network time is in there), not the whole run's wall clock, and three runs is too few to say much about latency anyway. I am reporting it because it moved in the same direction, not because 4.2 s is a promise.

An earlier version of this benchmark used a deterministic stand-in checker with estimated tokens (781 to 388). Those estimates are superseded by the live numbers above and I have left them out of the results on purpose.

## Traces and Screenshots

TODO: insert real Sentry dashboard screenshots here (capture guide: `SCREENSHOTS.md` in the repo).
- Dashboards -> AI Agents overview with the before-fix and after-fix runs
- Worst trace waterfall (AI Spans view) with the repeated `execute_tool read_source` and `chat` spans visible
- The indicted `gen_ai.chat` span opened up, showing `gen_ai.usage.*` token attributes
- Conversations view for the run's conversation id, if it shows something the waterfall does not
Check each image for DSN, org slug, and account email before uploading.

The repo also has three summary graphics under `screenshots/`. They are labelled summaries of the benchmark data. They are not dashboard screenshots and I will not present them as such.

## Bonus

The wasted tokens are the bonus finding, with a correction to my first reading of it. The same one-line pricing source was sent to the model four times, once per claim about it, but the source is 42 characters and each of those calls cost about 97 prompt tokens. The waste was mostly the repeated call itself: fixed instruction text in every prompt, plus a fresh reasoning completion per call. Grouping claims by source removed three of those calls. The traces showed which repeated span carried the cost, the `chat` span, and the per-call usage on those spans is what let me see the source bytes were the small part.

## Credits and disclosure

ClaimCheck, the claim-checking project this harness is based on, is my earlier work. The Sentry instrumentation, benchmark, and fix in TraceFix were built for this challenge. I used AI assistance while building and drafting, and I checked the numbers in this post against `bench-summary.json` and the test output before publishing. All claim and source inputs in the benchmark are synthetic. No user data was sent to Sentry or to the model provider.

