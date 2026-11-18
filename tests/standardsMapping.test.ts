import { test } from "node:test";
import assert from "node:assert/strict";
import { buildApplicabilityView } from "../src/lib/standardsMapping";
import { STANDARDS, STANDARDS_BY_KEY, mentionsStandard } from "../src/lib/standardsCatalog";
import { emptyAnswers, type Answers } from "../src/lib/formDefinition";

function answers(over: Partial<Answers>): Answers {
  return { ...emptyAnswers(), ...over };
}

test("catalog is internally consistent", () => {
  const keys = new Set(STANDARDS.map((s) => s.key));
  assert.equal(keys.size, STANDARDS.length, "keys unique");
  for (const s of STANDARDS) {
    assert.equal(s.attribution, "public", `${s.key} attribution`);
    for (const o of s.overlaps ?? []) assert.ok(keys.has(o), `${s.key} overlaps unknown ${o}`);
    for (const c of s.complements ?? []) assert.ok(keys.has(c), `${s.key} complements unknown ${c}`);
  }
});

test("a reported standard appears as reported-use", () => {
  const v = buildApplicabilityView(answers({ standardsUsed: ["opcUa"] }));
  const e = v.reported.find((x) => x.key === "opcUa");
  assert.ok(e);
  assert.ok(e.statuses.includes("reported-use"));
  assert.ok(!v.potential.some((x) => x.key === "opcUa"), "not also potential");
});

test("a standard named in the shortfall text is a reported limitation", () => {
  const v = buildApplicabilityView(answers({ standardsUsed: ["opcUa"], standardsShortfall: "OPC UA companion specs do not model our inspection results." }));
  assert.ok(v.reported[0].statuses.includes("reported-limitation"));
  const none = buildApplicabilityView(answers({ standardsUsed: ["opcUa"], standardsShortfall: "Nothing in particular; data quality was the issue." }));
  assert.ok(!none.reported[0].statuses.includes("reported-limitation"));
  // Short acronyms match on word boundaries only: "quality" must not count as "UA".
  const byNumber = buildApplicabilityView(answers({ standardsUsed: ["opcUa"], standardsShortfall: "IEC 62541 information models lack inspection semantics." }));
  assert.ok(byNumber.reported[0].statuses.includes("reported-limitation"));
});

test("mention detection handles short names and numeric designations", () => {
  assert.ok(mentionsStandard("We used MQTT but payloads were ad hoc", STANDARDS_BY_KEY.get("mqtt")!));
  assert.ok(mentionsStandard("ISO 23247 does not define twin validation", STANDARDS_BY_KEY.get("iso23247")!));
  assert.ok(mentionsStandard("isa-95 level 3 models", STANDARDS_BY_KEY.get("isa95")!));
  assert.ok(!mentionsStandard("The data quality assurance process", STANDARDS_BY_KEY.get("opcUa")!));
  assert.ok(!mentionsStandard("Restful habits", STANDARDS_BY_KEY.get("rest")!));
});

test("applicability rules fire from structured answers only", () => {
  const safety = buildApplicabilityView(answers({ safetyCritical: "yes" }));
  assert.ok(safety.potential.some((x) => x.key === "iso23894"), "ISO/IEC 23894 for safety-critical");
  const agentic = buildApplicabilityView(answers({ aiTechnologyType: ["agenticAi"] }));
  assert.ok(agentic.potential.some((x) => x.key === "mcp"));
  const plain = buildApplicabilityView(answers({}));
  assert.ok(!plain.potential.some((x) => x.key === "iso23894"));
  assert.ok(!plain.potential.some((x) => x.key === "mcp"));
  for (const p of plain.potential) assert.ok(p.notes[0].includes("Not reported by the submitter"), "inferred entries are labelled");
});

test("free-text standards are flagged, never invented", () => {
  const v = buildApplicabilityView(answers({ standardsUsed: ["other"], standardsUsedOther: "Our in-house schema v3" } as Partial<Answers>));
  for (const e of v.reported) {
    if (!STANDARDS_BY_KEY.has(e.key)) assert.equal(e.freeText, true);
  }
});

test("gap categories list which catalog standards partially address them", () => {
  const v = buildApplicabilityView(answers({ gapCategories: ["dataFormats", "safetyRisk"], criticalGap: "safetyRisk" }));
  const safety = v.gapCategories.find((g) => g.key === "safetyRisk");
  assert.ok(safety?.critical);
  assert.ok(safety.addressedBy.includes("iso23894"));
  const data = v.gapCategories.find((g) => g.key === "dataFormats");
  assert.equal(data?.critical, false);
  assert.ok(data.addressedBy.includes("opcUa"));
});

test("a used standard that should address a reported gap is marked coverage-gap", () => {
  const v = buildApplicabilityView(answers({ standardsUsed: ["opcUa"], gapCategories: ["dataFormats"] }));
  assert.ok(v.reported[0].statuses.includes("coverage-gap"));
});
