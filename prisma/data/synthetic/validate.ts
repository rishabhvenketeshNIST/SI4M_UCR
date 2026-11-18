// Merges a writer's texts-N.json with batch-N.skeleton.json into complete
// form answer documents and validates them with the app's own
// submit-level validation plus data-quality checks. Usage:
//   npx tsx prisma/data/synthetic/validate.ts prisma/data/synthetic/texts-3.json
// Prints OK (exit 0) or the problems (exit 1). Also used by prisma/seed.ts.

import fs from "node:fs";
import path from "node:path";
import { validateAnswers } from "../../../src/lib/validation";
import { emptyAnswers, getQuestion, type Answers } from "../../../src/lib/formDefinition";

type Skeleton = Record<string, unknown> & { n: number; title: string; textFields: string[]; roadmapNoteRows: string[] };
type Texts = Record<string, unknown> & { n: number; roadmapNotes?: Record<string, string> };

const SKELETON_META = new Set(["n", "textFields", "roadmapNoteRows"]);
const BANNED = /\b(synthetic|fictional|hypothetical|example)\b/i;
const MIN_LEN: Record<string, number> = { narrative: 300, gapDetail: 200, standardsShortfall: 120, summary: 40, manufacturingTask: 60, keyLessons: 120 };

export function mergeRecord(sk: Skeleton, tx: Texts): Answers {
  const answers: Answers = { ...emptyAnswers() };
  for (const [k, v] of Object.entries(sk)) if (!SKELETON_META.has(k)) answers[k] = v;
  for (const [k, v] of Object.entries(tx)) if (k !== "n" && k !== "roadmapNotes" && getQuestion(k)) answers[k] = v;
  const rp = (answers.roadmapPriorities as { timeframe: Record<string, string>; notes: Record<string, string> }) ?? { timeframe: {}, notes: {} };
  answers.roadmapPriorities = { timeframe: rp.timeframe, notes: { ...(rp.notes ?? {}), ...(tx.roadmapNotes ?? {}) } };
  return answers;
}

export function validateBatch(textsFile: string): { ok: boolean; problems: string[]; answers: Answers[]; skeleton: Skeleton[] } {
  const problems: string[] = [];
  const abs = path.resolve(textsFile);
  const skeletonFile = abs.replace(/texts-(\d+)\.json$/, "batch-$1.skeleton.json");
  if (!fs.existsSync(abs)) return { ok: false, problems: [`missing ${abs}`], answers: [], skeleton: [] };
  if (!fs.existsSync(skeletonFile)) return { ok: false, problems: [`missing ${skeletonFile}`], answers: [], skeleton: [] };

  let texts: Texts[];
  try {
    texts = JSON.parse(fs.readFileSync(abs, "utf-8"));
  } catch (e) {
    return { ok: false, problems: [`invalid JSON: ${(e as Error).message}`], answers: [], skeleton: [] };
  }
  const skeleton: Skeleton[] = JSON.parse(fs.readFileSync(skeletonFile, "utf-8"));
  if (!Array.isArray(texts)) return { ok: false, problems: ["top level must be an array"], answers: [], skeleton };
  if (texts.length !== skeleton.length) problems.push(`expected ${skeleton.length} records, got ${texts.length}`);

  const answers: Answers[] = [];
  skeleton.forEach((sk, i) => {
    const tx = texts[i];
    const tag = `#${i + 1} (n=${sk.n})`;
    if (!tx) return;
    if (tx.n !== sk.n) problems.push(`${tag}: n should be ${sk.n}`);

    for (const f of sk.textFields) {
      const v = tx[f];
      if (typeof v !== "string" || !v.trim()) problems.push(`${tag}: ${f} is required`);
      else if (MIN_LEN[f] && v.trim().length < MIN_LEN[f]) problems.push(`${tag}: ${f} too short (${v.trim().length} < ${MIN_LEN[f]})`);
    }
    for (const [k, v] of Object.entries(tx)) {
      if (k === "n" || k === "roadmapNotes") continue;
      if (!sk.textFields.includes(k)) problems.push(`${tag}: ${k} is not in this record's textFields`);
      if (typeof v !== "string") problems.push(`${tag}: ${k} must be a string`);
      else {
        if (BANNED.test(v)) problems.push(`${tag}: ${k} contains a banned word`);
        if (/[*#]{1,}|^\s*[-•]\s/m.test(v)) problems.push(`${tag}: ${k} looks like markdown/bullets`);
      }
    }
    const notes = tx.roadmapNotes ?? {};
    for (const row of sk.roadmapNoteRows) {
      if (typeof notes[row] !== "string" || !notes[row].trim()) problems.push(`${tag}: roadmapNotes.${row} is required`);
    }
    for (const row of Object.keys(notes)) {
      if (!sk.roadmapNoteRows.includes(row)) problems.push(`${tag}: roadmapNotes.${row} was not requested`);
      if (BANNED.test(notes[row])) problems.push(`${tag}: roadmapNotes.${row} contains a banned word`);
    }

    const merged = mergeRecord(sk, tx);
    const result = validateAnswers(merged, "submit");
    if (!result.ok) {
      for (const [field, msgs] of Object.entries(result.errors)) problems.push(`${tag}: schema — ${field}: ${msgs[0]}`);
    }
    answers.push(result.answers);
  });

  return { ok: problems.length === 0, problems, answers, skeleton };
}

if (require.main === module) {
  const file = process.argv[2];
  if (!file) {
    console.error("usage: npx tsx prisma/data/synthetic/validate.ts <texts-N.json>");
    process.exit(2);
  }
  const { ok, problems } = validateBatch(file);
  if (ok) console.log("OK");
  else {
    console.log(problems.join("\n"));
    console.log(`\n${problems.length} problem(s)`);
    process.exit(1);
  }
}
