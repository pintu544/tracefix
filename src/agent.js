// TraceFix agent: a claim-checker whose tool layer re-reads the same source
// for every claim (the waste Sentry traces will indict), plus the fix:
// a per-run source cache. Deterministic, no LLM key needed for the harness;
// swap `modelCall` for a real provider in the live run (21-23 Dec).
import * as Sentry from "@sentry/node";

export const SOURCES = {
  "src/pricing": "Pro plan is $20/mo. Free tier: 3 projects.",
  "src/limits": "API limit 1000 req/day on free tier.",
  "src/sla": "99.9% uptime SLA on paid plans.",
};

export function makeTools({ cache = false } = {}) {
  const store = new Map();
  const stats = { toolCalls: 0, sourceReads: 0, cacheHits: 0, tokens: 0 };
  async function readSource(id) {
    stats.toolCalls++;
    if (cache && store.has(id)) { stats.cacheHits++; return store.get(id); }
    stats.sourceReads++;
    const text = SOURCES[id];
    if (!text) throw new Error(`unknown source ${id}`);
    stats.tokens += Math.ceil(text.length / 4) + 120; // tool-result tokens, labelled estimate
    if (cache) store.set(id, text);
    return text;
  }
  return { readSource, stats };
}

export const TASKS = [
  { claim: "Pro plan costs $20/mo", source: "src/pricing", expect: true },
  { claim: "Free tier allows 3 projects", source: "src/pricing", expect: true },
  { claim: "Pro plan costs $50/mo", source: "src/pricing", expect: false },
  { claim: "Free API limit is 1000 req/day", source: "src/limits", expect: true },
  { claim: "Paid SLA is 99.9%", source: "src/sla", expect: true },
  { claim: "Free tier allows 10 projects", source: "src/pricing", expect: false },
];

function verdict(claim, text) {
  // Tiny deterministic checker standing in for the model call in the harness.
  const nums = claim.match(/\d+(\.\d+)?/g) || [];
  return nums.every((n) => text.includes(n));
}

export async function runAgent({ cache = false, traced = false } = {}) {
  const { readSource, stats } = makeTools({ cache });
  const results = [];
  const run = async () => {
    for (const t of TASKS) {
      const text = traced
        ? await Sentry.startSpan({ op: "execute_tool", name: `read_source ${t.source}` }, () => readSource(t.source))
        : await readSource(t.source);
      results.push({ claim: t.claim, ok: verdict(t.claim, text) === t.expect });
    }
  };
  if (traced) await Sentry.startSpan({ op: "invoke_agent", name: cache ? "claimcheck after-fix" : "claimcheck before-fix" }, run);
  else await run();
  return { cache, ...stats, passed: results.filter((r) => r.ok).length, total: results.length, results };
}
