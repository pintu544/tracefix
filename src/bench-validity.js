// Honest model naming + validity gates for the live bench.
// `auto` (and friends) are router requests, not models: the published model
// must be the served model from each API response, and a paired bench is
// only valid if every call was served by the same model.
export const ROUTER_NAMES = new Set(["auto", "nexus", "firerouter"]);

export function isRouterName(name) {
  return typeof name === "string" && ROUTER_NAMES.has(name.trim().toLowerCase());
}

// Validate one chat-completion response; returns the fields we record.
// Throws (failing the call) rather than guessing a model name.
export function validateResponse(data, claimsLength) {
  const served = data?.model;
  if (!served || isRouterName(served)) {
    throw new Error(`response model missing or is a router name: ${JSON.stringify(served ?? null)}`);
  }
  const choice = data.choices?.[0];
  const finishReason = choice?.finish_reason ?? null;
  if (finishReason !== "stop") {
    throw new Error(`finish_reason ${JSON.stringify(finishReason)} !== "stop" (truncated/filtered reply)`);
  }
  const text = choice?.message?.content ?? "";
  const match = text.match(/\[[\s\S]*?\]/);
  if (!match) throw new Error(`unparseable verdicts: ${text.slice(0, 200)}`);
  const verdicts = JSON.parse(match[0]).map(Boolean);
  if (verdicts.length !== claimsLength) {
    throw new Error(`verdict count ${verdicts.length} != claims ${claimsLength}`);
  }
  const reasoning = choice?.message?.reasoning_content ?? choice?.message?.reasoning ?? null;
  return {
    verdicts,
    responseText: text,
    responseModel: served,
    finishReason,
    responseId: data.id ?? null,
    systemFingerprint: data.system_fingerprint ?? null,
    hasReasoningContent: Boolean(reasoning),
    reasoningTokens: data.usage?.completion_tokens_details?.reasoning_tokens ?? null,
    promptTokens: data.usage?.prompt_tokens ?? 0,
    completionTokens: data.usage?.completion_tokens ?? 0,
  };
}

export function uniqueServedModels(calls) {
  return [...new Set(calls.map((c) => c.responseModel))];
}

// Refuse to publish a mixed-model bench as one paired comparison.
export function assertSingleServedModel(calls, { allowMixed = false } = {}) {
  const served = uniqueServedModels(calls);
  if (served.length !== 1 && !allowMixed) {
    throw new Error(
      `served models across bench = ${JSON.stringify(served)} (size ${served.length} != 1); ` +
        `refusing to write a mixed-model bench (set TRACEFIX_ALLOW_MIXED=1 to override)`,
    );
  }
  return served;
}

export function routeLabel(requestedModel) {
  return isRouterName(requestedModel)
    ? { provider: "Fireworks Nexus router", route: requestedModel }
    : { provider: "Fireworks", route: null };
}
