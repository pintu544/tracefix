import { test } from "node:test";
import assert from "node:assert/strict";
import { runAgent, makeTools, verdict, SOURCES } from "../src/agent.js";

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


test("unknown and prototype-chain sources throw and are not counted as reads", async () => {
  for (const id of ["src/nope", "toString", "constructor"]) {
    const { readSource, stats } = makeTools({ cache: true });
    await assert.rejects(() => readSource(id), /unknown source/);
    assert.equal(stats.sourceReads, 0);
    assert.equal(stats.cacheHits, 0);
  }
});

test("harness checker: whole-token numbers only, no vacuous pass", () => {
  assert.equal(verdict("Pro plan costs $2/mo", SOURCES["src/pricing"]), false);
  assert.equal(verdict("Pro plan costs $20/mo", SOURCES["src/pricing"]), true);
  assert.equal(verdict("Free tier allows 3 projects", "Free tier: 30 projects."), false);
  assert.equal(verdict("Pro plan includes SSO", SOURCES["src/pricing"]), false);
});
