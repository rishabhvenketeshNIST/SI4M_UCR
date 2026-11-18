import { test } from "node:test";
import assert from "node:assert/strict";
import { validateAnswers } from "../src/lib/validation";
import { FORM, isQuestionVisible } from "../src/lib/formDefinition";

test("an empty submission fails with an error on every required visible question", () => {
  const r = validateAnswers({}, "submit");
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.ok(r.errors.title, "title required");
  // Optional sections (lessons, gap drafting) only bind once started.
  const requiredVisible = FORM.filter((s) => !s.optional)
    .flatMap((s) => s.questions)
    .filter((q) => q.required && isQuestionVisible(q, r.answers));
  for (const q of requiredVisible) assert.ok(r.errors[q.id], `${q.id} should be flagged`);
});

test("a draft tolerates missing answers and coerces wrong-typed ones to empty", () => {
  const draft = validateAnswers({ title: "Draft" }, "draft");
  assert.equal(draft.ok, true);
  const coerced = validateAnswers({ title: "Draft", businessSector: 42 }, "draft");
  assert.equal(coerced.ok, true);
  assert.deepEqual(coerced.answers.businessSector, []);
});

test("unknown option keys are rejected", () => {
  const r = validateAnswers({ title: "x", maturity: "notAnOption" }, "draft");
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.errors.maturity);
});

test("unknown fields are dropped, not stored", () => {
  const r = validateAnswers({ title: "x", hacker: "<script>" }, "draft");
  assert.equal("hacker" in r.answers, false);
});
