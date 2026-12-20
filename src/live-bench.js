// TraceFix live-model paired bench (16 Dec 2026).
// Before-fix: every claim re-reads its source (uncached) and makes its own
// model call with the source text in the prompt — the waste the Sentry trace
// indicted. After-fix: per-run source cache + claims grouped by source, so
// each source is read once and sent to the model once.
// Token numbers are real provider usage (Fireworks), not estimates.
// Spans follow Sentry's gen_ai conventions (gen_ai.invoke_agent /
// gen_ai.chat / gen_ai.execute_tool) with gen_ai.usage.* token attributes
// copied from the provider response, so runs land in the Agents dashboards
// and Conversations view. Inputs are synthetic claim/source text only.
import * as Sentry from "@sentry/node";
import { writeFileSync } from "node:fs";
import { TASKS, makeTools } from "./agent.js";
import { validateResponse, assertSingleServedModel, uniqueServedModels, routeLabel, median, parseRunCount, identicalPromptTokens } from "./bench-validity.js";

const rawCalls = []; // per-call served model/usage/finish_reason for bench-raw-<date>.json

const MODEL = process.env.TRACEFIX_MODEL || "accounts/fireworks/models/glm-5p3";
const API = "https://api.fireworks.ai/inference/v1/chat/completions";
if (!process.env.FIREWORKS_API_KEY) throw new Error("FIREWORKS_API_KEY env required");

if (process.env.SENTRY_DSN) {
  Sentry.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 1.0, environment: "tracefix-live-bench" });
}
const traced = Boolean(process.env.SENTRY_DSN);
// --write replaces the published bench-summary.json (incl. its Sentry
// conversation ids). An untraced run must not silently overwrite a traced
// summary; opt in explicitly if that is really intended.
if (process.argv.includes("--write") && !traced && process.env.TRACEFIX_ALLOW_UNTRACED_WRITE !== "1") {
  throw new Error(
    "--write without SENTRY_DSN would overwrite the traced bench-summary.json; " +
      "set SENTRY_DSN, or TRACEFIX_ALLOW_UNTRACED_WRITE=1 to override",
  );
}

async function modelVerdicts(sourceText, claims) {
  const prompt =
    `Source text:\n"""${sourceText}"""\n\n` +
    `For each claim below, decide if it is supported by the source text.\n` +
    claims.map((c, i) => `${i + 1}. ${c}`).join("\n") +
    `\n\nReply with ONLY a JSON array of booleans, one per claim, e.g. [true,false].`;
  const t0 = Date.now();
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.FIREWORKS_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0,
      max_tokens: 300,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`Fireworks ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const v = validateResponse(data, claims.length); // fails on missing/router model or non-stop finish
  const record = { ...v, prompt, claims, requestedModel: MODEL, latencyMs: Date.now() - t0, _run: currentRun, _variant: currentVariant };
  rawCalls.push(record);
  return record;
}

// One traced run: gen_ai.invoke_agent parent, gen_ai.execute_tool and
// gen_ai.chat children, one conversation id for the whole run.
async function runVariant(variant, cache, body) {
  const conversationId = `tracefix-${variant}-live-${globalThis.crypto.randomUUID()}`;
  const totals = { promptTokens: 0, completionTokens: 0 };
  const ctx = {
    conversationId,
    async readTool(readSource, stats, source) {
      if (!traced) return readSource(source);
      const hitsBefore = stats.cacheHits;
      return Sentry.startSpan(
        {
          op: "gen_ai.execute_tool",
          name: "execute_tool read_source",
          attributes: {
            "gen_ai.operation.name": "execute_tool",
            "gen_ai.agent.name": `claimcheck-${variant}`,
            "gen_ai.conversation.id": conversationId,
            "gen_ai.tool.name": "read_source",
            "gen_ai.tool.call.arguments": JSON.stringify({ source }),
          },
        },
        async (span) => {
          const text = await readSource(source);
          span.setAttributes({
            "gen_ai.tool.call.result": JSON.stringify({ source, text }),
            "tracefix.cache_hit": stats.cacheHits > hitsBefore,
          });
          return text;
        },
      );
    },
    async chat(sourceText, claims) {
      if (!traced) return modelVerdicts(sourceText, claims);
      return Sentry.startSpan(
        {
          op: "gen_ai.chat",
          name: `chat ${MODEL}`,
          attributes: {
            "gen_ai.operation.name": "chat",
            "gen_ai.provider.name": "fireworks",
            "gen_ai.agent.name": `claimcheck-${variant}`,
            "gen_ai.conversation.id": conversationId,
            "gen_ai.request.model": MODEL,
            "gen_ai.request.temperature": 0,
            ...(routeLabel(MODEL).route ? { "tracefix.route": routeLabel(MODEL).route } : {}),
          },
        },
        async (span) => {
          const r = await modelVerdicts(sourceText, claims);
          totals.promptTokens += r.promptTokens;
          totals.completionTokens += r.completionTokens;
          span.setAttributes({
            "gen_ai.response.model": r.responseModel,
            "gen_ai.usage.input_tokens": r.promptTokens,
            "gen_ai.usage.output_tokens": r.completionTokens,
            "gen_ai.usage.total_tokens": r.promptTokens + r.completionTokens,
            "gen_ai.input.messages": JSON.stringify([{ role: "user", content: r.prompt }]),
            "gen_ai.output.messages": JSON.stringify([{ role: "assistant", content: r.responseText }]),
            ...(r.finishReason
              ? { "gen_ai.response.finish_reasons": JSON.stringify([r.finishReason]) }
              : {}),
          });
          return r;
        },
      );
    },
  };
  if (!traced) return { ...(await body(ctx)), conversationId };
  Sentry.setConversationId?.(conversationId);
  try {
    const result = await Sentry.startSpan(
      {
        op: "gen_ai.invoke_agent",
        name: `invoke_agent claimcheck ${variant} (live)`,
        attributes: {
          "gen_ai.operation.name": "invoke_agent",
          "gen_ai.agent.name": `claimcheck-${variant}`,
          "gen_ai.conversation.id": conversationId,
          "gen_ai.provider.name": "fireworks",
          "gen_ai.request.model": MODEL,
          ...(routeLabel(MODEL).route ? { "tracefix.route": routeLabel(MODEL).route } : {}),
          "tracefix.variant": variant,
          "tracefix.cache_enabled": cache,
        },
      },
      async (span) => {
        const result = await body(ctx);
        span.setAttributes({
          "gen_ai.usage.input_tokens": totals.promptTokens,
          "gen_ai.usage.output_tokens": totals.completionTokens,
          "gen_ai.usage.total_tokens": totals.promptTokens + totals.completionTokens,
        });
        return result;
      },
    );
    return { ...result, conversationId };
  } finally {
    Sentry.setConversationId?.(null);
  }
}

async function runBefore() {
  const { readSource, stats } = makeTools({ cache: false });
  let promptTokens = 0, completionTokens = 0, latencyMs = 0, modelCalls = 0, passed = 0;
  return runVariant("before-fix", false, async (ctx) => {
    for (const t of TASKS) {
      const text = await ctx.readTool(readSource, stats, t.source);
      const r = await ctx.chat(text, [t.claim]);
      modelCalls++; promptTokens += r.promptTokens; completionTokens += r.completionTokens; latencyMs += r.latencyMs;
      if (r.verdicts[0] === t.expect) passed++;
    }
    return { sourceReads: stats.sourceReads, cacheHits: stats.cacheHits, modelCalls, promptTokens, completionTokens, totalTokens: promptTokens + completionTokens, latencyMs, passed, total: TASKS.length };
  });
}

async function runAfter() {
  const { readSource, stats } = makeTools({ cache: true });
  const bySource = new Map();
  for (const t of TASKS) {
    if (!bySource.has(t.source)) bySource.set(t.source, []);
    bySource.get(t.source).push(t);
  }
  let promptTokens = 0, completionTokens = 0, latencyMs = 0, modelCalls = 0, passed = 0;
  return runVariant("after-fix", true, async (ctx) => {
    for (const [source, tasks] of bySource) {
      // First read populates cache; repeat claims hit it instead of re-reading.
      let text;
      for (const _ of tasks) text = await ctx.readTool(readSource, stats, source);
      const r = await ctx.chat(text, tasks.map((t) => t.claim));
      modelCalls++; promptTokens += r.promptTokens; completionTokens += r.completionTokens; latencyMs += r.latencyMs;
      tasks.forEach((t, i) => { if (r.verdicts[i] === t.expect) passed++; });
    }
    return { sourceReads: stats.sourceReads, cacheHits: stats.cacheHits, modelCalls, promptTokens, completionTokens, totalTokens: promptTokens + completionTokens, latencyMs, passed, total: TASKS.length };
  });
}

const RUNS = parseRunCount(process.env.TRACEFIX_RUNS);
const runs = [];
let currentRun = -1, currentVariant = null;
for (let i = 0; i < RUNS; i++) {
  currentRun = i; currentVariant = "before";
  const before = await runBefore();
  currentVariant = "after";
  const after = await runAfter();
  before.servedModels = uniqueServedModels(rawCalls.filter((c) => c._run === i && c._variant === "before"));
  after.servedModels = uniqueServedModels(rawCalls.filter((c) => c._run === i && c._variant === "after"));
  runs.push({ before, after });
  console.log(`run ${i + 1}: before ${before.totalTokens} tok ${before.passed}/${before.total} | after ${after.totalTokens} tok ${after.passed}/${after.total}`);
  if (traced) console.log(`  conversations: before=${before.conversationId} after=${after.conversationId}`);
}
// traced:true in the summary must mean spans actually flushed to Sentry,
// not merely that a DSN was set.
const flushed = traced ? await Sentry.flush(5000) : false;
if (traced && !flushed) {
  throw new Error("Sentry flush did not complete within 5s; refusing to report this run as traced");
}

const agg = (side) => ({
  sourceReads: median(runs.map((r) => r[side].sourceReads)),
  cacheHits: median(runs.map((r) => r[side].cacheHits)),
  modelCalls: median(runs.map((r) => r[side].modelCalls)),
  promptTokens: median(runs.map((r) => r[side].promptTokens)),
  completionTokens: median(runs.map((r) => r[side].completionTokens)),
  totalTokens: median(runs.map((r) => r[side].totalTokens)),
  latencyMs: median(runs.map((r) => r[side].latencyMs)),
  passed: `${runs.reduce((s, r) => s + r[side].passed, 0)}/${runs.reduce((s, r) => s + r[side].total, 0)}`,
});
const before = agg("before"), after = agg("after");
const allowMixed = process.env.TRACEFIX_ALLOW_MIXED === "1";
const servedModels = assertSingleServedModel(rawCalls, { allowMixed });
const promptIdentical = identicalPromptTokens(runs);
const { provider, route } = routeLabel(MODEL);
const summary = {
  generatedAt: new Date().toISOString(),
  note:
    "LIVE model bench: provider usage tokens from the API response, median of paired runs. " +
    (route
      ? `Requested router \`${route}\`; served model(s) recorded per run from each response. `
      : "") +
    "Before = uncached re-read + one model call per claim. After = per-run source cache + claims grouped by source (source sent once). " +
    "Same-model check is name-level (served model string)" +
    (promptIdentical.before && promptIdentical.after
      ? ", backed by identical prompt tokens across runs."
      : "; prompt tokens were NOT identical across runs (see promptTokensIdentical).") +
    (allowMixed ? " MIXED SERVED MODELS (TRACEFIX_ALLOW_MIXED=1): not a single-model paired comparison." : ""),
  requestedModel: MODEL,
  servedModels,
  // `model` is the single served model only; never a router name.
  ...(servedModels.length === 1 ? { model: servedModels[0] } : {}),
  provider,
  traced: traced && flushed,
  ...(allowMixed ? { allowMixed: true } : {}),
  promptTokensIdentical: promptIdentical,
  runs: RUNS,
  before,
  after,
  tokenReductionPct: Math.round((1 - after.totalTokens / before.totalTokens) * 100),
  perRun: runs.map((r) => ({
    ...r,
    tokenReductionPct: Math.round((1 - r.after.totalTokens / r.before.totalTokens) * 1000) / 10,
  })),
};
console.log(JSON.stringify(summary, null, 2));
if (process.argv.includes("--write")) {
  writeFileSync(new URL("../bench-summary.json", import.meta.url), JSON.stringify(summary, null, 2) + "\n");
  const date = summary.generatedAt.slice(0, 10);
  writeFileSync(
    new URL(`../bench-raw-${date}.json`, import.meta.url),
    JSON.stringify({ generatedAt: summary.generatedAt, requestedModel: MODEL, servedModels, calls: rawCalls }, null, 2) + "\n",
  );
  console.log(`wrote bench-summary.json + bench-raw-${date}.json (${rawCalls.length} calls, served: ${servedModels.join(", ")})`);
}
