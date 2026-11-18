// Seeds the repository with the 200 generated demonstration use cases
// in prisma/data/synthetic: batch-N.skeleton.json holds the
// categorical answers (built by build_skeleton.py for full coverage of
// every option), texts-N.json holds the free-text answers. validate.ts
// merges and checks each record with the app's own submit-level validation
// before anything is inserted.
//
// Rows are inserted directly as "published" with `synthetic = true`; the
// approval workflow applies to real submissions, not to this seed.
//
// By default only previously seeded synthetic rows are replaced; real
// submissions are left alone. Pass --all to wipe every use case first.
// Either way the consolidated gap register is cleared and must be rebuilt.
//
// Run with: npm run db:seed            (replace synthetic rows only)
//           npm run db:seed -- --all   (wipe everything, then seed)

import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { embedText } from "../src/lib/embeddings";
import { answersToColumns, embeddingText, facetRows } from "../src/lib/useCaseData";
import { validateBatch } from "./data/synthetic/validate";
import type { Answers } from "../src/lib/formDefinition";

const prisma = new PrismaClient();

const ORG_DESCRIPTORS: Record<string, string[]> = {
  manufacturer: ["Mid-size manufacturer", "Tier-1 supplier", "Contract manufacturer", "Multi-plant manufacturer", "Family-owned manufacturer"],
  technologyProvider: ["Industrial AI software vendor", "Automation technology provider", "Machine vision vendor"],
  systemIntegrator: ["Automation system integrator", "Industrial IT integrator"],
  researchAcademia: ["University research group", "Applied research institute"],
  government: ["National laboratory", "Government research program"],
  tradeAssociationSdo: ["Industry association", "Standards committee working group"],
  publicPrivatePartnership: ["Manufacturing innovation institute", "Public-private consortium"],
};

async function main() {
  const wipeAll = process.argv.includes("--all");
  const dir = path.join(__dirname, "data", "synthetic");
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^texts-\d+\.json$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  if (files.length === 0) {
    console.log("No texts-N.json files in prisma/data/synthetic — nothing to seed.");
    return;
  }

  const records: { answers: Answers; org: string }[] = [];
  for (const file of files) {
    const { ok, problems, answers, skeleton } = validateBatch(path.join(dir, file));
    if (!ok) {
      console.error(`${file} failed validation:\n${problems.join("\n")}`);
      process.exit(1);
    }
    answers.forEach((a, i) => {
      const orgType = ((skeleton[i].organizationType as string[]) ?? ["manufacturer"])[0];
      const pool = ORG_DESCRIPTORS[orgType] ?? ORG_DESCRIPTORS.manufacturer;
      records.push({ answers: a, org: pool[i % pool.length] });
    });
  }
  console.log(`Validated ${records.length} synthetic use cases from ${files.length} batch files.`);

  if (wipeAll) {
    const all = await prisma.useCase.deleteMany();
    console.log(`--all: removed ${all.count} use cases.`);
  } else {
    const removed = await prisma.useCase.deleteMany({ where: { synthetic: true } });
    if (removed.count > 0) console.log(`Removed ${removed.count} previously seeded synthetic use cases.`);
  }
  // Gap-register evidence links cascade with their use cases; the consolidated
  // gaps themselves are tied to that evidence, so clear them and ask for a
  // rebuild (admin: POST /api/sdo/gaps or the button on /sdo/gaps).
  const gaps = await prisma.standardsGap.deleteMany();
  if (gaps.count > 0) console.log(`Cleared ${gaps.count} consolidated gaps; rebuild the gap register after seeding.`);

  console.log("Inserting (computing embeddings locally)...");
  const now = Date.now();
  const spread = 540 * 24 * 60 * 60 * 1000;
  for (const [i, rec] of records.entries()) {
    const embedding = JSON.stringify(await embedText(embeddingText(rec.answers)));
    const t = ((i * 7919) % 997) / 997;
    const createdAt = new Date(now - Math.floor(t * spread));
    await prisma.useCase.create({
      data: {
        ...answersToColumns(rec.answers),
        submitterName: null,
        submitterOrg: rec.org,
        submitterEmail: null,
        submittedByUserId: null,
        status: "published",
        submittedAt: createdAt,
        publishedAt: createdAt,
        synthetic: true,
        embedding,
        createdAt,
        updatedAt: createdAt,
        facets: { create: facetRows(rec.answers) },
      },
    });
    if ((i + 1) % 25 === 0 || i === records.length - 1) console.log(`  ${i + 1}/${records.length}`);
  }
  console.log("Done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
