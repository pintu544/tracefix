import * as Sentry from "@sentry/node";
import { writeFileSync } from "node:fs";
import { runAgent } from "./agent.js";

if (process.env.SENTRY_DSN) {
  Sentry.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 1.0, environment: "tracefix-bench" });
}
const traced = Boolean(process.env.SENTRY_DSN);
const before = await runAgent({ cache: false, traced });
const after = await runAgent({ cache: true, traced });
const flushed = traced ? await Sentry.flush(5000) : false;
if (traced && !flushed) console.error("warning: Sentry flush did not complete within 5s; run not reported as traced");

const summary = {
  generatedAt: new Date().toISOString(),
  note: "Deterministic harness; token counts are estimates, not provider usage. The published live-model numbers are in bench-summary.json.",
  traced: traced && flushed,
  before: { toolCalls: before.toolCalls, sourceReads: before.sourceReads, cacheHits: before.cacheHits, estTokens: before.tokens, passed: `${before.passed}/${before.total}` },
  after: { toolCalls: after.toolCalls, sourceReads: after.sourceReads, cacheHits: after.cacheHits, estTokens: after.tokens, passed: `${after.passed}/${after.total}` },
};
console.log(JSON.stringify(summary, null, 2));
// Harness estimates go to their own file: writing them to bench-summary.json
// would silently replace the published live-model bench.
if (process.argv.includes("--write")) {
  writeFileSync(new URL("../bench-summary-harness.json", import.meta.url), JSON.stringify(summary, null, 2) + "\n");
  console.log("wrote bench-summary-harness.json (deterministic estimates; bench-summary.json untouched)");
}
