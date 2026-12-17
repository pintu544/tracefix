import { test } from "node:test";
import assert from "node:assert/strict";
import * as Sentry from "@sentry/node";
import { runAgent } from "../src/agent.js";

// Captures the Sentry envelope with a mock transport (no network, fake DSN)
// and asserts the gen_ai span conventions the Agents dashboards key on:
// gen_ai.invoke_agent parent, gen_ai.execute_tool children, conversation id
// and tool attributes on every span.
test("traced run emits gen_ai spans with conversation + tool attributes", async () => {
  const envelopes = [];
  Sentry.init({
    dsn: "https://public@o0.ingest.sentry.io/0",
    tracesSampleRate: 1.0,
    transport: () => ({
      send: async (envelope) => {
        envelopes.push(envelope);
        return {};
      },
      flush: async () => true,
    }),
  });
  const r = await runAgent({ cache: true, traced: true, conversationId: "tracefix-test-1" });
  assert.equal(r.passed, r.total);
  await Sentry.flush(2000);

  const items = envelopes.flatMap((e) => e[1]);
  const tx = items.find(([h]) => h.type === "transaction")?.[1];
  assert.ok(tx, "transaction envelope present");
  assert.equal(tx.contexts.trace.op, "gen_ai.invoke_agent");
  assert.equal(tx.contexts.trace.data["gen_ai.conversation.id"], "tracefix-test-1");
  assert.equal(tx.contexts.trace.data["gen_ai.agent.name"], "claimcheck-after-fix");

  const spanItems = items.filter(([h]) => h.type === "span").flatMap(([, p]) => p.items);
  assert.equal(spanItems.length, 6, "one execute_tool span per claim");
  for (const s of spanItems) {
    assert.equal(s.attributes["sentry.op"].value, "gen_ai.execute_tool");
    assert.equal(s.attributes["gen_ai.tool.name"].value, "read_source");
    assert.equal(s.attributes["gen_ai.conversation.id"].value, "tracefix-test-1");
    assert.ok(s.attributes["gen_ai.tool.call.arguments"].value.includes("src/"));
  }
  const cacheHits = spanItems.filter((s) => s.attributes["tracefix.cache_hit"].value === true);
  assert.equal(cacheHits.length, 3);
});
