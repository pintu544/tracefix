// TraceFix live-model paired bench (16 Dec 2026).
// Before-fix: every claim re-reads its source (uncached) and makes its own
// model call with the source text in the prompt — the waste the Sentry trace
// indicted. After-fix: per-run source cache + claims grouped by source, so
// each source is read once and sent to the model once.
// Token numbers are real provider usage (Fireworks), not estimates.
import * as Sentry from "@sentry/node";
import { writeFileSync } from "node:fs";
import { SOURCES, TASKS, makeTools } from "./agent.js";

const MODEL = process.env.TRACEFIX_MODEL || "accounts/fireworks/models/glm-5p3";
const API = "https://api.fireworks.ai/inference/v1/chat/completions";
if (!process.env.FIREWORKS_API_KEY) throw new Error("FIREWORKS_API_KEY env required");

if (process.env.SENTRY_DSN) {
  Sentry.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 1.0, environment: "tracefix-live-bench" });
}
const traced = Boolean(process.env.SENTRY_DSN);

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
  const text = data.choices?.[0]?.message?.content ?? "";
  const match = text.match(/\[[\s\S]*?\]/);
  if (!match) throw new Error(`unparseable verdicts: ${text.slice(0, 200)}`);
  const verdicts = JSON.parse(match[0]).map(Boolean);
  if (verdicts.length !== claims.length) throw new Error(`verdict count ${verdicts.length} != claims ${claims.length}`);
  return {
    verdicts,
    promptTokens: data.usage?.prompt_tokens ?? 0,
    completionTokens: data.usage?.completion_tokens ?? 0,
    latencyMs: Date.now() - t0,
  };
}

async function span(op, name, fn) {
  return traced ? Sentry.startSpan({ op, name }, fn) : fn();
}

async function runBefore() {
  const { readSource, stats } = makeTools({ cache: false });
  let promptTokens = 0, completionTokens = 0, latencyMs = 0, modelCalls = 0, passed = 0;
  await span("invoke_agent", "claimcheck before-fix (live)", async () => {
    for (const t of TASKS) {
      const text = await span("execute_tool", `read_source ${t.source}`, () => readSource(t.source));
      const r = await span("chat", `chat ${MODEL}`, () => modelVerdicts(text, [t.claim]));
      modelCalls++; promptTokens += r.promptTokens; completionTokens += r.completionTokens; latencyMs += r.latencyMs;
      if (r.verdicts[0] === t.expect) passed++;
    }
  });
  return { sourceReads: stats.sourceReads, cacheHits: stats.cacheHits, modelCalls, promptTokens, completionTokens, totalTokens: promptTokens + completionTokens, latencyMs, passed, total: TASKS.length };
}

async function runAfter() {
  const { readSource, stats } = makeTools({ cache: true });
  const bySource = new Map();
  for (const t of TASKS) {
    if (!bySource.has(t.source)) bySource.set(t.source, []);
    bySource.get(t.source).push(t);
  }
  let promptTokens = 0, completionTokens = 0, latencyMs = 0, modelCalls = 0, passed = 0;
  await span("invoke_agent", "claimcheck after-fix (live)", async () => {
    for (const [source, tasks] of bySource) {
      // First read populates cache; repeat claims hit it instead of re-reading.
      let text;
      for (const _ of tasks) text = await span("execute_tool", `read_source ${source}`, () => readSource(source));
      const r = await span("chat", `chat ${MODEL}`, () => modelVerdicts(text, tasks.map((t) => t.claim)));
      modelCalls++; promptTokens += r.promptTokens; completionTokens += r.completionTokens; latencyMs += r.latencyMs;
      tasks.forEach((t, i) => { if (r.verdicts[i] === t.expect) passed++; });
    }
  });
  return { sourceReads: stats.sourceReads, cacheHits: stats.cacheHits, modelCalls, promptTokens, completionTokens, totalTokens: promptTokens + completionTokens, latencyMs, passed, total: TASKS.length };
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const RUNS = Number(process.env.TRACEFIX_RUNS || 3);
const runs = [];
for (let i = 0; i < RUNS; i++) {
  const before = await runBefore();
  const after = await runAfter();
  runs.push({ before, after });
  console.log(`run ${i + 1}: before ${before.totalTokens} tok ${before.passed}/${before.total} | after ${after.totalTokens} tok ${after.passed}/${after.total}`);
}
if (traced) await Sentry.flush(5000);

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
const summary = {
  generatedAt: new Date().toISOString(),
  note: "LIVE model bench: real Fireworks usage tokens, median of paired runs. Before = uncached re-read + one model call per claim. After = per-run source cache + claims grouped by source (source sent once).",
  model: MODEL,
  provider: "Fireworks",
  traced,
  runs: RUNS,
  before,
  after,
  tokenReductionPct: Math.round((1 - after.totalTokens / before.totalTokens) * 100),
  perRun: runs,
};
console.log(JSON.stringify(summary, null, 2));
if (process.argv.includes("--write")) writeFileSync(new URL("../bench-summary.json", import.meta.url), JSON.stringify(summary, null, 2) + "\n");
