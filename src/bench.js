import * as Sentry from "@sentry/node";
import { writeFileSync } from "node:fs";
import { runAgent } from "./agent.js";

if (process.env.SENTRY_DSN) {
  Sentry.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 1.0, environment: "tracefix-bench" });
}
const traced = Boolean(process.env.SENTRY_DSN);
const before = await runAgent({ cache: false, traced });
const after = await runAgent({ cache: true, traced });
if (traced) await Sentry.flush(5000);

const summary = {
  generatedAt: new Date().toISOString(),
  note: "Deterministic harness; token counts are estimates. Live-model run replaces these numbers before publishing.",
  traced,
  before: { toolCalls: before.toolCalls, sourceReads: before.sourceReads, cacheHits: before.cacheHits, estTokens: before.tokens, passed: `${before.passed}/${before.total}` },
  after: { toolCalls: after.toolCalls, sourceReads: after.sourceReads, cacheHits: after.cacheHits, estTokens: after.tokens, passed: `${after.passed}/${after.total}` },
};
console.log(JSON.stringify(summary, null, 2));
if (process.argv.includes("--write")) writeFileSync(new URL("../bench-summary.json", import.meta.url), JSON.stringify(summary, null, 2) + "\n");
