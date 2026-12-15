import { test } from "node:test";
import assert from "node:assert/strict";
import { runAgent } from "../src/agent.js";

test("before: re-reads same source per claim, all verdicts correct", async () => {
  const r = await runAgent({ cache: false });
  assert.equal(r.passed, r.total);
  assert.equal(r.sourceReads, 6);
  assert.equal(r.cacheHits, 0);
});
test("after: cache cuts source reads, verdicts unchanged", async () => {
  const r = await runAgent({ cache: true });
  assert.equal(r.passed, r.total);
  assert.equal(r.sourceReads, 3);
  assert.equal(r.cacheHits, 3);
});
test("after uses fewer estimated tokens than before", async () => {
  const b = await runAgent({ cache: false });
  const a = await runAgent({ cache: true });
  assert.ok(a.tokens < b.tokens);
});
