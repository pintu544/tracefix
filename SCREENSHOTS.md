# TraceFix — real Sentry screenshots: capture guide

Status 17 Dec 2026: NOT captured. No Sentry connector exists, Doppler
(`muse`/`dev`) holds only the `SENTRY_DSN` name — no `SENTRY_AUTH_TOKEN`,
org slug, or project slug — and a DSN can only ingest, never read the
dashboard. Capture needs the maintainer's signed-in Sentry browser session (or an
auth token + org/project slug added to Doppler by the maintainer; never paste either
in chat).

## Why a fresh traced run is required first

The 16 Dec bench traces used bare span ops (`invoke_agent`, `execute_tool`,
`chat`) with no token-usage attributes. The challenge requires sending
model calls, tool calls, **and token usage**, and the Agents dashboards key
on `gen_ai.*` ops/attributes. Code was fixed 17 Dec:

- `gen_ai.invoke_agent` parent (`invoke_agent claimcheck before-fix (live)` /
  `after-fix`), `gen_ai.agent.name`, `gen_ai.conversation.id` per run
- `gen_ai.execute_tool` children (`execute_tool read_source`,
  `gen_ai.tool.name`, arguments/result, `tracefix.cache_hit`)
- `gen_ai.chat` children (`chat <model>`, provider/model attributes,
  `gen_ai.usage.input_tokens` / `output_tokens` / `total_tokens` copied from
  the Fireworks usage response, input/output messages)
- Agent span carries total `gen_ai.usage.*`; bench prints both conversation
  ids per run for exact lookup
- Verified locally: `npm test` 17/17 (20 Dec QA round), including a mock-transport test that
  asserts the harness envelope's invoke_agent/execute_tool ops/attributes
  (live chat-span usage is evidenced by the traced bench, not unit tests). Dashboard visibility
  is still unverified until someone looks.

Fresh traced run DONE 17 Dec via Nexus router `auto` (served
deepseek-v4p1-flash-1214-ultrafast, no billing cleared/spend);
conversation ids are in `bench-summary.json` perRun. Screenshot those
runs. Do not screenshot the old bare-op traces as final evidence.

## Capture sequence (after the fresh traced run)

1. Use the 17 Dec conversation ids in `bench-summary.json` perRun (no
   re-run needed; Nexus access ends 23 Dec 05:29 IST if one ever is).
2. In Sentry: **Dashboards → AI Agents** (Overview / Models / Tools).
   Screenshot the overview showing `claimcheck-before-fix` and
   `claimcheck-after-fix` → `screenshots/sentry-agents-overview.png`.
3. Open the before-fix run's trace, **AI Spans** view. Screenshot the
   waterfall with repeated `execute_tool read_source` + `chat` pairs →
   `screenshots/sentry-before-waterfall.png`.
4. Open one `gen_ai.chat` span; screenshot its attributes with
   `gen_ai.usage.*` visible → `screenshots/sentry-chat-span-usage.png`.
5. Open the after-fix trace waterfall (3 chat spans, cache hits on tool
   spans) → `screenshots/sentry-after-waterfall.png`.
6. **Conversations** view: open the before-fix conversation id printed by
   the bench; screenshot if it shows the message/tool replay →
   `screenshots/sentry-conversation.png`. Note the finding for the Bonus
   section either way.

## Redaction check on every image before commit/upload

- No DSN, org slug, project slug, account email, or API key visible
  (check URL bar, sidebar, and span attributes).
- Browser zoom so span names/attributes are readable at 1080p.
- The three `screenshots/tracefix-*.png` graphics are labelled
  summaries/schematic, regenerated 17 Dec to the Nexus re-bench by
  `screenshots/make_graphics.py` — never present them as dashboard shots.
- Chat spans are named `chat auto` (requested router); caption screenshots
  with the served model `deepseek-v4p1-flash-1214-ultrafast`
  (`gen_ai.response.model`) so `auto` is not read as the model.
