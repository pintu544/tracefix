# TraceFix — Nexus re-bench decision pack (17 Dec 2026, prep only)

**Status:** No live calls made, nothing spent, no files in the bench/post changed
by this pack. Publish target 27 Dec evening IST; hard deadline 28 Dec 13:29 IST.
Tests re-verified 17 Dec: `npm test` 4/4. Repo clean at `121cc28`.

## Recommendation (one line)

**Re-bench via Nexus router `auto` before 23 Dec — do not clear Fireworks
platform billing for TraceFix.** Run it on the maintainer's go, ideally 18 Dec, hard
stop 22 Dec evening IST (Nexus Pro access ends 23 Dec 05:29 IST; do not rely
on that morning). Keep the 16 Dec glm-5p3 bench as a labelled historical
artifact; publish only the new run's numbers, model naming, screenshots,
graphics and narration, changed together or not at all.

Why, in order of weight:

1. **Clearing billing probably does not unblock glm-5p3.** There are two
   separate blocks, and they are easy to conflate:
   - Fireworks *platform* account suspended, HTTP 412 (16 Dec), not proven
     cleared. Clearing it is owner-only at fireworks.ai/account/billing,
     amount unknown, real spend.
   - The current Doppler `FIREWORKS_API_KEY` is a *Nexus-plan* key: named
     `glm-5p3` returns 403 "not included in the Nexus plan" (verified 16 Dec),
     while router `auto` returned 200 serving
     `deepseek-v4p1-flash-1214-ultrafast`.
   Paying the platform bill does not change what the Nexus-plan key may call.
   Option A additionally needs a platform key restored into Doppler and
   verified — more the maintainer steps, unknown cost, unknown clearance time, for a
   bench that costs ~27 tiny calls either way.
2. **A fresh traced run is mandatory regardless.** The 16 Dec traces used bare
   span ops with no token-usage attributes; the `gen_ai.*` instrumentation
   landed 17 Dec and has only mock-transport test evidence. Screenshots must
   come from a new run (SCREENSHOTS.md). So the choice is not "re-run vs keep
   numbers" — it is "which model the mandatory re-run uses, and whether the
   published numbers come from that same run." Publishing glm-5p3 numbers
   beside `auto`/DeepSeek screenshots (hybrid, Option C) puts two models'
   evidence in one story and invites exactly the honesty question the draft
   currently answers cleanly.
3. **`auto` is already paid for and proven on this key.** Nexus Pro is
   cancelled (no charge) with access to 23 Dec 05:29 IST. The full paired
   bench is 3 runs × (6 + 3) = 27 calls, roughly 4–5k tokens at glm-5p3
   scale (36 calls including the 9-call smoke run) — negligible against the allowance, and the same route QuerySwarm
   already migrated to on 16 Dec with served-model reporting
   (`~/workspace/queryswarm/spec/FALLBACK-ROUTER-2026-12-16.md`).
4. **The story survives the model swap.** The claim is about repeated work
   (6 reads/calls → 3 reads + 3 cache hits / 3 calls, source text sent once
   per source), not about glm-5p3. Prompt-token reduction is structural.
   What changes is the headline % and latency — which must be re-derived,
   not carried over (see naming/numbers plan).

## Options compared

| | A. Clear billing, re-run glm-5p3 | B. Re-bench via Nexus `auto` (recommended) | C. Hybrid: keep 16 Dec numbers, fresh screenshots on `auto` |
|---|---|---|---|
| New spend | Yes, unknown amount + the maintainer billing step | None within existing Nexus access | None |
| Unblocks by itself? | No — also needs platform key back in Doppler; 412 clearance unproven | Yes, route verified 200 on 16 Dec on current key | Yes for screenshots only |
| Deadline risk | Clearance time unknown; publish 27 Dec | Must run before 23 Dec 05:29 IST; 5+ days of buffer if run 18 Dec | Low |
| Numbers/graphics/narration | Likely near-identical prompt tokens (same tokenizer); still re-verify every number | All change together: title %, hook, table, per-run spread, caveats, 3 graphics, narration re-record | Numbers stay, but screenshots show a different model + different token usage than the table |
| Honesty risk | Lowest if it works | Router served-model naming (manageable, below) | Highest: evidence mismatch a judge can see in the screenshots |
| Failure mode | Paid, still 403/suspended, then B under time pressure | `auto` serves mixed models or verdicts fail → gates below, fall back to C-labelled or A | Post reads as two benches stitched together |

Option D (another provider's free key, e.g. Nebius credit): same full
numbers/naming rewrite as B plus new-key setup and an unverified route.
No benefit over B; not pursued.

## Honest model naming (the core risk of B, and the fix)

`auto` is a router request, not a model. Never publish "model: auto" as if
it were one, and never name DeepSeek unless the response says so for every
call. The QuerySwarm precedent is the template: request `auto`, report the
served model from the API response per call, derive claims from served
models only.

Current code gaps in `src/live-bench.js` (verified by reading it 17 Dec):

- `MODEL` already honours `TRACEFIX_MODEL` (line 15) and the endpoint/key env
  are unchanged for Nexus — so `TRACEFIX_MODEL=auto` runs with **zero code
  change**. That is precisely the trap: it would run and produce a summary
  that says `model: "auto"`, `provider: "Fireworks"`, and a hardcoded note
  claiming "real Fireworks usage tokens" (lines 220–222), with
  `gen_ai.provider.name: "fireworks"` and chat spans named `chat auto`.
- `responseModel` (`data.model`) is captured per call and put on the chat
  span as `gen_ai.response.model`, but it is **not** in `bench-summary.json`
  or `perRun` — the published artifact would not prove what served.
- Nothing checks that before/after (or run-to-run) were served by the same
  model. If `auto` routes differently mid-bench, the paired comparison is
  invalid and must not be published as one bench.

### Prep patch (apply before the live run; small, testable offline)

1. Record `servedModels` (unique `data.model` values) per variant per run,
   and a top-level `servedModels` + `requestedModel` in the summary.
   Keep `model` for back-compat only if it equals the single served model;
   otherwise drop/rename it so no reader mistakes `auto` for a model.
2. Make `provider`/`note` derive from the route: e.g.
   `provider: "Fireworks Nexus router"` and note text "requested router
   `auto`; served model(s) recorded per run; token counts are provider
   usage from the API response." Span attributes: keep
   `gen_ai.request.model: "auto"`, `gen_ai.response.model: <served>`, set
   Keep `gen_ai.provider.name: "fireworks"` (standard value the Agents
   dashboard groups on; the API is still Fireworks) and add a custom
   `tracefix.route: "auto"` attribute so screenshot and text agree without
   breaking the convention.
3. **Validity gates in code** (Claude seat, 17 Dec — the naive version of
   this gate can pass while measuring nothing):
   - `responseModel: data.model ?? MODEL` (line 52) must lose the fallback:
     if `data.model` is missing or equals a router name
     (`auto`/`nexus`/`firerouter`), fail the call. Otherwise a model-less
     response records `"auto"`, the served set is `{"auto"}` (size 1), and
     the mixed-model check passes vacuously.
   - If the set of served models across all calls has size ≠ 1, refuse
     `--write` (exit non-zero) unless an explicit override env is set.
   - Require `finish_reason === "stop"` on every call (currently captured,
     never checked): a truncated reasoning reply can make the lazy
     JSON-array regex grab a bracketed fragment (e.g. `[1]`) that parses as
     a verdict. Record whether responses carry reasoning content and
     whether reasoning tokens are inside `completion_tokens` — if they are,
     total-token % mostly measures reasoning verbosity, not the fix.
   - Record response `id` / `system_fingerprint` when present; same model
     string ≠ same deployment/quantization, so the post must say the
     same-model check is name-level, backed by identical prompt tokens.
   - Save raw per-call responses (served model, usage, finish_reason,
     content; synthetic inputs only, no keys) to a committed
     `bench-raw-<date>.json`: after 23 Dec nobody can re-run to answer a
     judge or fix a post error, so every number must be checkable offline.
   - Reproducibility: default `MODEL` glm-5p3 403s on a Nexus key, so a
     reader running `bench:live` from the post hits an error. Either change
     the default to the route actually used or state in README/post which
     key/route reproduction needs and point at the raw file.
4. Add/extend a mock-transport test asserting served-model recording + the
   mixed-model refusal. Keep `npm test` green (currently 4/4).
5. Preserve history before any `--write`:
   `cp bench-summary.json bench-summary-glm-2026-12-16.json` and commit it
   labelled historical (16 Dec, glm-5p3, pre-`gen_ai` traces). Never
   overwrite the only copy of the old numbers.

### Publishable wording (fill from the actual run, not from 16 Dec)

- "…calls the Fireworks Nexus router (`auto`) at temperature 0. The router
  served `<served-model-from-response>` for all 27 calls in this bench;
  per-run served models are in `bench-summary.json`."
- If served model differs from the 16 Dec DeepSeek ultrafast string, use the
  new string verbatim from the response. Do not copy
  `deepseek-v4p1-flash-1214-ultrafast` into the post unless this run's
  responses say it.
- Caveat to add: "A router can serve a different model tomorrow; the
  before/after comparison here is valid because every call in both variants
  was served by the same model, which the bench now checks."

## Numbers update plan (change together or not at all)

Expect movement, do not anchor on 42%:

- **Prompt tokens will change** (different tokenizer than glm-5p3): 455 → 254
  will not reproduce. The structural claim is "source sent once per source
  instead of once per claim"; quote the new deterministic prompt numbers.
- **Completion tokens are the variance**: DeepSeek-flash-class models may
  answer more/less tersely; `max_tokens: 300` and the JSON-array regex parse
  are the failure points. If verdict text is unparseable or truncated, that
  run fails the gate below — do not hand-fix verdicts.
- **Latency will likely drop a lot** (ultrafast route vs 11.3 s → 6.1 s).
  Report summed model time as before, keep the "3 runs is too few" caveat;
  do not headline latency.
- **Headline %** = recomputed median total-token reduction; per-run spread
  recomputed. If the % lands far from 42, the title changes to the real
  number — a smaller honest % beats a carried-over 42.
- **Pre-register the headline before the run** (Claude seat): structural,
  deterministic numbers lead — reads 6→3 (+3 cache hits), calls 6→3,
  prompt-token reduction — with total-token % and latency secondary,
  labelled "on the model the router served". Decide this now; no re-runs
  to fish for a better %. "Retry once" below is for validity-gate failures
  only, never for an unimpressive %.
- **Median rows:** `agg()` medians each field separately, so with noisier
  completions prompt + completion may not equal total in the table. Either
  publish the median run as a whole row or keep the draft's existing
  "each row is that metric's own median" disclosure — check arithmetic on
  the new numbers before choosing.

Files that must move in one commit-set after a passing run:
`bench-summary.json` (+ historical copy), `README.md` table/model line,
`DEV-POST-DRAFT.md` (title, hook, What I Built model line, span-tree example,
table, per-run line, prompt-token paragraph, caveats, TODO header removal),
`DEMO-SCRIPT.md`, `demo/narration.txt` → re-record `demo/narration.mp3`
(generated voice, disclosed; re-check ≤3:00), all three
`screenshots/tracefix-*.png` graphics, `PUBLISH-CHECKLIST.md`,
`SCREENSHOTS.md` (blocker text), then real Sentry screenshots per
SCREENSHOTS.md from the same run's conversation ids.

## Exact run sequence (on the maintainer's go; prep patch first)

```bash
cd ~/workspace/tracefix
npm test                                   # must stay green after prep patch
cp bench-summary.json bench-summary-glm-2026-12-16.json   # historical, commit it

# Keys injected from Doppler/env by the parent/the maintainer — never typed into a
# shared screen, never pasted in chat. (No doppler CLI on this VM; env
# injection is the existing route. FIREWORKS_API_KEY = current Nexus-plan
# key, SENTRY_DSN as before.)
# Smoke first: ONE paired run, no write, check served model + verdicts:
TRACEFIX_MODEL=auto TRACEFIX_RUNS=1 npm run bench:live
# Gates on smoke output (below). If pass, full bench with write:
TRACEFIX_MODEL=auto npm run bench:live:write   # 3 paired runs, 27 calls
```

Save from stdout: both conversation ids per run (for Sentry screenshots),
the full summary JSON. Then screenshots per `SCREENSHOTS.md` steps 2–6,
redaction check (no DSN/org slug/email), then the change-together file list
above, re-run `npm test`, commit + push, verify repo numbers match
`bench-summary.json` before demo cut and 27 Dec publish.

Timing: smoke+bench is minutes of calls; the long pole is screenshots
(needs the maintainer's signed-in Sentry session) and narration/graphics updates.
Running the bench 18 Dec leaves 19–22 Dec for those, with Nexus access
still alive if a re-run is needed. Do not schedule the first attempt for
22 Dec evening or 23 Dec morning — allowance exhaustion (QuerySwarm filing
20–21 Dec draws on the same Nexus access) or a router change would leave
no retry window. The 27-call bench itself is negligible allowance; the
risk is access ending, not volume.

## Acceptance gates (all must pass, else stop and re-decide)

1. Smoke run: HTTP 200 on `auto`, verdicts 6/6 both variants, parseable JSON
   arrays, `data.model` present and not a router name on every response,
   `finish_reason === "stop"` on every call.
2. Single served model across all calls in smoke and full bench (code gate
   above). Mixed → do not write/publish as one bench; retry once in the
   window, else fall back (below).
3. Full bench verdicts 18/18 both sides. Any miss → investigate prompt/
   grouping behaviour on this model; do not publish a token saving bought
   with wrong verdicts, and do not quietly drop the failing claim.
4. Prompt tokens identical across the 3 runs per side (deterministic
   prompts). If not, something non-deterministic entered the prompt — stop.
5. Traced run visible in Sentry Agents/Conversations with `gen_ai.usage.*`
   on chat spans before screenshots are taken; old bare-op traces never
   presented as final evidence.
6. Every published number traceable to the new `bench-summary.json` +
   `bench-raw-<date>.json`; grep the repo (incl. `demo/narration.txt`,
   `DEMO-SCRIPT.md`) for stale `984|569|42%|glm-5p3|11.3` outside the
   historical file and review log before publish; graphics checked
   manually (binary, cannot grep).
7. Event rules re-checked for any model/provider or reproducibility
   constraint before the run; Sentry trace retention on the maintainer's plan
   confirmed to cover 27 Dec publish + judging, screenshots taken
   immediately after the run while conversation ids are fresh.

## Risks and fallbacks

- **`auto` serves a different model than 16 Dec, or mixes models.** Naming
  plan + code gate handle the first; mixing invalidates pairing — retry
  within the window, or pin via a router route that served consistently
  (`nexus`/`firerouter` also returned 200 on 16 Dec, firerouter serving the
  non-ultrafast DeepSeek) only with the same served-model recording/gates,
  and name the route actually used.
- **Verdicts fail / unparseable on this model** (reasoning text, truncation
  at 300 tokens). One retry; if structural, fall back to Option C explicitly
  labelled (historical glm-5p3 bench + fresh traced run on `auto` for
  screenshots, mismatch disclosed in post) or revisit A with eyes open on
  cost. Do not raise `max_tokens`/change the prompt mid-comparison without
  re-running both variants and disclosing the change.
- **Nexus allowance exhausted, or the key dies early.** The 16 Dec 200 is
  one data point and the platform account is suspended; do not assume the
  Nexus key survives to 23 Dec. Run TraceFix first on 18 Dec (36 calls
  incl. smoke) rather than after the 20–21 Dec QuerySwarm filing crunch.
- **412/billing temptation:** if the maintainer clears billing anyway for other
  reasons, that does not retroactively validate glm-5p3 numbers beside
  `auto` screenshots; pick one bench and publish that one whole.
- **Screenshots still need the maintainer's Sentry session** — unchanged by this
  decision; book it with the bench run so conversation ids are fresh.

## Seat review

- **Cursor** (`cursor-review`, timeout 600, output to file): blocked —
  exit 1, `Cannot use this model: grok-4.7-high. Available models:` (empty).
  No findings; not retried on a paid/unknown model.
- **Grok** (`grok-review`, timeout 600, output to file): exit 0 after ~6 min
  but returned only a two-line preamble, no findings. Counted as no review.
- **Claude** (optional seat, plan mode, read-only): completed. Agreed with
  Option B + change-together; findings incorporated above — vacuous
  served-model gate (`?? MODEL` fallback), unchecked `finish_reason`/
  reasoning tokens, median-row arithmetic, keep `gen_ai.provider.name:
  "fireworks"` + `tracefix.route`, 36 not 27 calls, pre-register headline,
  commit raw responses, reproducibility default, key-may-die-early,
  retention + rules checks. No scores claimed for blocked seats.
