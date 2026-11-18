import { test } from "node:test";
import assert from "node:assert/strict";
import { CRITERIA, DEFAULT_WEIGHTS, WEIGHT_PRESETS, parseWeights, scoreGap, sensitivity, type GapAggregates } from "../src/lib/prioritization";

function agg(over: Partial<GapAggregates> = {}): GapAggregates {
  return {
    supportCount: 5,
    categoryCount: 4,
    maxSupportInRegister: 10,
    sectors: ["automotive", "aerospace"],
    functions: ["qualityInspection"],
    aiTypes: ["taskSpecificMl"],
    sectorsInRepository: 10,
    aiTypesInRepository: 4,
    maturity: { pilotPoc: 2, scaling: 2, fullyScaled: 1 },
    outcomes: { success: 3, partialSuccess: 2 },
    safetyCritical: 1,
    severity: { severe: 1 },
    barriers: { standardsInterop: 2 },
    timeframes: { near: 3, mid: 1, long: 1 },
    quantified: 3,
    paybackKnown: 2,
    investmentHigh: 1,
    transferabilityHigh: 2,
    transferabilityAnswered: 4,
    standardsUsedAny: 3,
    standardsAddressing: 1,
    rdNeededNo: 2,
    rdNeededYesMaybe: 2,
    verifiedAny: 4,
    meanConfidence: 0.7,
    ...over,
  };
}

test("score is bounded 0–100 and has one entry per criterion", () => {
  const s = scoreGap(agg());
  assert.ok(s.total >= 0 && s.total <= 100, `total ${s.total}`);
  assert.equal(s.criteria.length, CRITERIA.length);
  for (const c of s.criteria) {
    assert.ok(c.value >= 0 && c.value <= 1, `${c.key} value ${c.value}`);
    assert.ok(c.explanation.length > 0, `${c.key} has an explanation`);
  }
});

test("scoring is deterministic", () => {
  assert.deepEqual(scoreGap(agg()), scoreGap(agg()));
});

test("prevalence rises with supporting use cases; shares are per supporting use case", () => {
  const prevalence = (n: number) => scoreGap(agg({ supportCount: n })).criteria.find((c) => c.key === "prevalence")!.value;
  assert.ok(prevalence(10) > prevalence(5) && prevalence(5) > prevalence(1));
  // With the same one safety-critical case, a bigger gap has a smaller safety share.
  const safety = (n: number) => scoreGap(agg({ supportCount: n })).criteria.find((c) => c.key === "safety")!.value;
  assert.ok(safety(1) >= safety(10));
});

test("safety-first preset raises a safety-critical gap relative to a benign one", () => {
  const safe = agg({ safetyCritical: 0, severity: {} });
  const unsafe = agg({ safetyCritical: 5, severity: { catastrophic: 5 } });
  const diffBalanced = scoreGap(unsafe, WEIGHT_PRESETS.balanced).total - scoreGap(safe, WEIGHT_PRESETS.balanced).total;
  const diffSafety = scoreGap(unsafe, WEIGHT_PRESETS["safety-first"]).total - scoreGap(safe, WEIGHT_PRESETS["safety-first"]).total;
  assert.ok(diffSafety > diffBalanced, `${diffSafety} > ${diffBalanced}`);
});

test("a zero weight removes a criterion's contribution", () => {
  const w = { ...DEFAULT_WEIGHTS, prevalence: 0 };
  const s = scoreGap(agg(), w);
  assert.equal(s.criteria.find((c) => c.key === "prevalence")?.contribution, 0);
});

test("empty evidence yields low confidence", () => {
  const s = scoreGap(agg({ supportCount: 0, categoryCount: 1, meanConfidence: 0 }));
  assert.equal(s.confidence, "low");
});

test("parseWeights falls back to defaults and clamps junk", () => {
  assert.deepEqual(parseWeights(undefined), DEFAULT_WEIGHTS);
  assert.deepEqual(parseWeights("nope"), DEFAULT_WEIGHTS);
  const w = parseWeights({ prevalence: 99, safety: -3, urgency: "2", bogus: 1 });
  assert.ok(w.prevalence <= 10, "upper clamp");
  assert.ok(w.safety >= 0, "lower clamp");
  assert.equal(w.urgency, 2);
  assert.equal((w as Record<string, number>).bogus, undefined);
  assert.equal(Object.keys(w).length, CRITERIA.length);
});

test("sensitivity reports a rank per preset for each gap", () => {
  const ranks = sensitivity([
    { id: "a", aggregates: agg({ supportCount: 10 }) },
    { id: "b", aggregates: agg({ supportCount: 1, categoryCount: 0, safetyCritical: 0, severity: {}, outcomes: { success: 1 }, maturity: { conceptRd: 1 }, barriers: {}, timeframes: { near: 0, mid: 0, long: 1 }, quantified: 0, paybackKnown: 0, investmentHigh: 0, transferabilityHigh: 0, transferabilityAnswered: 1, standardsUsedAny: 1, standardsAddressing: 1, rdNeededNo: 0, rdNeededYesMaybe: 1, verifiedAny: 0, meanConfidence: 0.2, sectors: ["automotive"], aiTypes: ["taskSpecificMl"] }) },
  ]);
  for (const preset of Object.keys(WEIGHT_PRESETS)) {
    assert.equal(ranks.a[preset], 1, `a first under ${preset}`);
    assert.equal(ranks.b[preset], 2, `b second under ${preset}`);
  }
});
