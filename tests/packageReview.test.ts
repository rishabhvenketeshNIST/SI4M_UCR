import { test } from "node:test";
import assert from "node:assert/strict";
import { DRAFT_KEYS, carryOver, effectiveDraft, guidanceText, parseEdits, parseReviews, reviewSummary, sectionProvenance, validateSectionValue } from "../src/lib/packageReview";
import type { DraftSections } from "../src/lib/contributions";

function draft(): DraftSections {
  return {
    problemStatement: "P",
    manufacturingContext: "M",
    proposedOpportunity: "O",
    potentialScope: "S",
    technicalRequirements: [{ statement: "should A", rationale: "because", refs: ["UC-1"] }],
    interfacesAndData: "I",
    performanceMetrics: [{ metric: "m", definition: "d", refs: [] }],
    testMethods: [{ method: "t", description: "d", refs: ["UC-2"] }],
    verificationValidation: "V",
    uncertaintyQuantification: "U",
    safetyAndRisk: "R",
    researchNeeds: [{ need: "n", refs: [] }],
    suggestedTimeframe: "near",
    assumptions: ["a1"],
    insufficientEvidence: ["e1"],
    committeeBriefing: "B",
  };
}

test("every draft section has a definition and validates its own shape", () => {
  const d = draft();
  for (const k of DRAFT_KEYS) assert.ok(validateSectionValue(k, d[k]), k);
  assert.equal(validateSectionValue("problemStatement", 42), false);
  assert.equal(validateSectionValue("assumptions", ["ok", 1]), false);
  assert.equal(validateSectionValue("technicalRequirements", [{ statement: "x" }]), false, "missing fields");
  assert.equal(validateSectionValue("technicalRequirements", [{ statement: "x", rationale: "y", refs: "UC-1" }]), false, "refs must be an array");
  assert.equal(validateSectionValue("notASection", "x"), false);
});

test("effective draft overlays reviewer edits without touching the original", () => {
  const original = draft();
  const eff = effectiveDraft(original, { problemStatement: "Edited" });
  assert.equal(eff?.problemStatement, "Edited");
  assert.equal(eff?.manufacturingContext, "M");
  assert.equal(original.problemStatement, "P");
  assert.equal(effectiveDraft(null, { problemStatement: "x" }), null);
});

test("provenance reflects verdicts and edits", () => {
  const reviews = parseReviews(JSON.stringify({ problemStatement: { state: "accepted", note: "", updatedAt: "", userId: "u" }, potentialScope: { state: "needsWork", note: "too broad", updatedAt: "", userId: "u" } }));
  const edits = { manufacturingContext: "edited" };
  assert.equal(sectionProvenance("problemStatement", reviews, edits), "reviewed");
  assert.equal(sectionProvenance("manufacturingContext", reviews, edits), "edited");
  assert.equal(sectionProvenance("potentialScope", reviews, edits), "needsWork");
  assert.equal(sectionProvenance("committeeBriefing", reviews, edits), "ai");
  assert.deepEqual(reviewSummary(reviews, edits), { accepted: 1, needsWork: 1, pending: DRAFT_KEYS.length - 2, edited: 1 });
});

test("parsers ignore junk and unknown sections", () => {
  assert.deepEqual(parseEdits("not json"), {});
  assert.deepEqual(parseEdits(JSON.stringify({ bogus: "x", problemStatement: 7, assumptions: ["fine"] })), { assumptions: ["fine"] });
  const r = parseReviews(JSON.stringify({ problemStatement: { state: "weird" }, bogus: { state: "accepted" } }));
  assert.equal(r.problemStatement?.state, "pending");
  assert.equal(Object.keys(r).length, 1);
});

test("carry-over keeps only accepted sections, preferring reviewer text", () => {
  const prev = draft();
  const edits = { problemStatement: "Edited P", potentialScope: "Edited S" };
  const reviews = parseReviews(JSON.stringify({ problemStatement: { state: "accepted" }, manufacturingContext: { state: "accepted" }, potentialScope: { state: "needsWork", note: "x" } }));
  const out = carryOver(prev, edits, reviews);
  assert.deepEqual(out.edits, { problemStatement: "Edited P", manufacturingContext: "M" });
  assert.deepEqual(Object.keys(out.reviews).sort(), ["manufacturingContext", "problemStatement"]);
  // Without a model draft, only reviewer-written accepted text can carry over.
  assert.deepEqual(carryOver(null, edits, reviews).edits, { problemStatement: "Edited P" });
});

test("guidance text names accepted and needs-work sections with notes", () => {
  const reviews = parseReviews(JSON.stringify({ problemStatement: { state: "accepted" }, potentialScope: { state: "needsWork", note: "Narrow to inspection data." } }));
  const g = guidanceText(draft(), { problemStatement: "Edited P" }, reviews);
  assert.match(g, /ACCEPTED[\s\S]*Problem statement[\s\S]*Edited P/);
  assert.match(g, /NEEDS WORK[\s\S]*Potential scope[\s\S]*Narrow to inspection data/);
  assert.equal(guidanceText(null, {}, reviews), "");
});
