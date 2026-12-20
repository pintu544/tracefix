import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateResponse,
  assertSingleServedModel,
  uniqueServedModels,
  isRouterName,
  routeLabel,
  median,
  parseRunCount,
  identicalPromptTokens,
} from "../src/bench-validity.js";

const ok = (model, content = "[true,false]") => ({
  id: "resp-1",
  model,
  choices: [{ finish_reason: "stop", message: { content } }],
  usage: { prompt_tokens: 10, completion_tokens: 5 },
});

test("records served model from response, not the requested router name", () => {
  const r = validateResponse(ok("accounts/fireworks/models/deepseek-v4p1-flash-1214-ultrafast"), 2);
  assert.equal(r.responseModel, "accounts/fireworks/models/deepseek-v4p1-flash-1214-ultrafast");
  assert.equal(r.finishReason, "stop");
  assert.equal(r.promptTokens, 10);
});

test("fails when response model is missing or a router name (no vacuous pass)", () => {
  assert.throws(() => validateResponse(ok(undefined), 2), /router name/);
  assert.throws(() => validateResponse(ok("auto"), 2), /router name/);
  assert.throws(() => validateResponse(ok("nexus"), 2), /router name/);
});

test("fails on non-stop finish_reason (truncated reply)", () => {
  const d = ok("some-model");
  d.choices[0].finish_reason = "length";
  assert.throws(() => validateResponse(d, 2), /finish_reason/);
});

test("mixed served models refuse; single served model passes", () => {
  const calls = [{ responseModel: "m1" }, { responseModel: "m1" }];
  assert.deepEqual(assertSingleServedModel(calls), ["m1"]);
  assert.deepEqual(uniqueServedModels(calls), ["m1"]);
  assert.throws(
    () => assertSingleServedModel([...calls, { responseModel: "m2" }]),
    /mixed-model/,
  );
  assert.deepEqual(
    assertSingleServedModel([...calls, { responseModel: "m2" }], { allowMixed: true }),
    ["m1", "m2"],
  );
});

test("route label names the Nexus router honestly", () => {
  assert.equal(isRouterName("auto"), true);
  assert.deepEqual(routeLabel("auto"), { provider: "Fireworks Nexus router", route: "auto" });
  assert.deepEqual(routeLabel("accounts/fireworks/models/glm-5p3"), {
    provider: "Fireworks",
    route: null,
  });
});


test("verdict parsing is strict: no coercion, no first-bracket extraction", () => {
  // '["false"]' must not coerce to [true]; prose brackets must not be
  // mistaken for the verdict array; non-booleans are refused.
  assert.throws(() => validateResponse(ok("m", '["false"]'), 1), /boolean array/);
  assert.throws(() => validateResponse(ok("m", "Claim [1] is unsupported: [false]"), 1), /unparseable/);
  assert.throws(() => validateResponse(ok("m", '[0,"no"]'), 2), /boolean array/);
  assert.deepEqual(validateResponse(ok("m", " [true, false] "), 2).verdicts, [true, false]);
});

test("missing or invalid usage fails instead of recording 0 tokens", () => {
  const noUsage = ok("m", "[true]");
  delete noUsage.usage;
  assert.throws(() => validateResponse(noUsage, 1), /usage/);
  const bad = ok("m", "[true]");
  bad.usage = { prompt_tokens: -5, completion_tokens: "x" };
  assert.throws(() => validateResponse(bad, 1), /usage/);
});

test("router paths are not served models", () => {
  assert.equal(isRouterName("accounts/fireworks/routers/auto"), true);
  assert.throws(() => validateResponse(ok("accounts/fireworks/routers/auto"), 2), /router name/);
  assert.equal(isRouterName("deepseek-v4p1-flash-1214-ultrafast"), false);
});

test("median is a true median and refuses an empty sample", () => {
  assert.equal(median([840, 848, 854]), 848);
  assert.equal(median([840, 854]), 847);
  assert.throws(() => median([]), /empty/);
});

test("run count must be a positive integer", () => {
  assert.equal(parseRunCount(undefined), 3);
  assert.equal(parseRunCount("5"), 5);
  for (const bad of ["0", "-1", "2.5", "abc"]) {
    assert.throws(() => parseRunCount(bad), /positive integer/);
  }
});

test("identicalPromptTokens reports per side, not assumed", () => {
  const runs = [
    { before: { promptTokens: 580 }, after: { promptTokens: 316 } },
    { before: { promptTokens: 580 }, after: { promptTokens: 320 } },
  ];
  assert.deepEqual(identicalPromptTokens(runs), { before: true, after: false });
});
