// Honest model naming + validity gates for the live bench.
// `auto` (and friends) are router requests, not models: the published model
// must be the served model from each API response, and a paired bench is
// only valid if every call was served by the same model.
export const ROUTER_NAMES = new Set(["auto", "nexus", "firerouter"]);

export function isRouterName(name) {
  if (typeof name !== "string") return false;
  const normalized = name.trim().toLowerCase();
  // Exact router names, and router paths like accounts/fireworks/routers/auto
  // whose last segment is a router name, are requests, not served models.
  const lastSegment = normalized.split("/").filter(Boolean).at(-1);
  return ROUTER_NAMES.has(normalized) || ROUTER_NAMES.has(lastSegment) || normalized.includes("/routers/");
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
  // The prompt demands ONLY a JSON array of booleans. Parse the whole reply
  // strictly: extracting the first [...] or coercing with Boolean() would
  // silently turn '["false"]' or 'Claim [1]: [false]' into a wrong verdict.
  let verdicts;
  try {
    verdicts = JSON.parse(text.trim());
  } catch {
    throw new Error(`unparseable verdicts (expected ONLY a JSON boolean array): ${text.slice(0, 200)}`);
  }
  if (!Array.isArray(verdicts) || verdicts.some((v) => typeof v !== "boolean")) {
    throw new Error(`verdicts are not a JSON boolean array: ${text.slice(0, 200)}`);
  }
  if (verdicts.length !== claimsLength) {
    throw new Error(`verdict count ${verdicts.length} != claims ${claimsLength}`);
  }
  // Token numbers are the published result: missing/invalid usage must fail
  // the bench, never silently record 0 tokens.
  const { prompt_tokens: promptTokens, completion_tokens: completionTokens } = data.usage ?? {};
  if (!Number.isInteger(promptTokens) || promptTokens < 0 ||
      !Number.isInteger(completionTokens) || completionTokens < 0) {
    throw new Error(
      `missing/invalid usage token counts: prompt_tokens=${JSON.stringify(promptTokens ?? null)} ` +
        `completion_tokens=${JSON.stringify(completionTokens ?? null)}`,
    );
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
    promptTokens,
    completionTokens,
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

// True median (mean of the two middle values for an even count); refuses an
// empty sample instead of reporting undefined/NaN as a bench result.
export function median(xs) {
  if (!Array.isArray(xs) || xs.length === 0) throw new Error("median of empty sample");
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// TRACEFIX_RUNS must be a positive integer; 0/NaN/fractional would otherwise
// produce an empty or mislabelled bench.
export function parseRunCount(raw) {
  if (raw === undefined) return 3;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`TRACEFIX_RUNS must be a positive integer, got ${JSON.stringify(raw)}`);
  }
  return n;
}

// Whether prompt tokens really were identical across runs, per side. The
// summary note may only claim this check when it actually held.
export function identicalPromptTokens(runs) {
  const side = (name) => new Set(runs.map((r) => r[name].promptTokens)).size === 1;
  return { before: side("before"), after: side("after") };
}
