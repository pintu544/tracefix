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
    // Own-property check: SOURCES["toString"] etc. must not resolve via the
    // prototype chain, and a failed lookup is not a source read.
    if (!Object.hasOwn(SOURCES, id)) throw new Error(`unknown source ${id}`);
    stats.sourceReads++;
    const text = SOURCES[id];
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

export function verdict(claim, text) {
  // Tiny deterministic checker standing in for the model call in the harness.
  // No number in the claim = nothing this checker can verify, so it must not
  // vacuously pass. Numbers match as whole tokens, not substrings ("$2" is
  // not supported by "$20", "3 projects" is not supported by "30 projects").
  const nums = claim.match(/\d+(\.\d+)?/g) || [];
  if (nums.length === 0) return false;
  return nums.every((n) =>
    new RegExp(`(?<![\\d.])${n.replace(".", "\\.")}(?![\\d.])`).test(text),
  );
}

export async function runAgent({ cache = false, traced = false, conversationId } = {}) {
  const { readSource, stats } = makeTools({ cache });
  const results = [];
  const variant = cache ? "after-fix" : "before-fix";
  const convId = conversationId || `tracefix-${variant}-${globalThis.crypto.randomUUID()}`;
  const readTraced = async (source) => {
    const hitsBefore = stats.cacheHits;
    return Sentry.startSpan(
      {
        op: "gen_ai.execute_tool",
        name: "execute_tool read_source",
        attributes: {
          "gen_ai.operation.name": "execute_tool",
          "gen_ai.agent.name": `claimcheck-${variant}`,
          "gen_ai.conversation.id": convId,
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
  };
  const run = async () => {
    for (const t of TASKS) {
      const text = traced ? await readTraced(t.source) : await readSource(t.source);
      results.push({ claim: t.claim, ok: verdict(t.claim, text) === t.expect });
    }
  };
  if (traced) {
    Sentry.setConversationId?.(convId);
    await Sentry.startSpan(
      {
        op: "gen_ai.invoke_agent",
        name: `invoke_agent claimcheck ${variant}`,
        attributes: {
          "gen_ai.operation.name": "invoke_agent",
          "gen_ai.agent.name": `claimcheck-${variant}`,
          "gen_ai.conversation.id": convId,
          "tracefix.variant": variant,
          "tracefix.cache_enabled": cache,
        },
      },
      run,
    );
    Sentry.setConversationId?.(null);
  } else await run();
  return { cache, conversationId: convId, ...stats, passed: results.filter((r) => r.ok).length, total: results.length, results };
}
