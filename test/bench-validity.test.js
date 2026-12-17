import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateResponse,
  assertSingleServedModel,
  uniqueServedModels,
  isRouterName,
  routeLabel,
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
