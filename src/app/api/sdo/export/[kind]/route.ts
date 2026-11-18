import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserFromRequest } from "@/lib/auth";
import { listGaps, categoryLabel } from "@/lib/gapIntelligence";
import { scoreGap, DEFAULT_WEIGHTS } from "@/lib/prioritization";
import { computeOverview } from "@/lib/sdoAnalytics";
import { optionLabel } from "@/lib/formDefinition";
import { logAudit } from "@/lib/audit";
import type { TechnicalPackage } from "@/lib/contributions";
import { DRAFT_SECTIONS, effectiveDraft, parseEdits, parseReviews, sectionProvenance, PACKAGE_STATUS_LABELS, type PackageStatus } from "@/lib/packageReview";

export const runtime = "nodejs";

// GET /api/sdo/export/[kind]?format=csv|md[&id=]
//   gaps       Standards gap assessment (all gaps, with scores, evidence counts)
//   landscape  AI manufacturing standards landscape (counts)
//   roadmap    Standards development roadmap (gaps by timeframe)
//   package    Technical contribution package for one gap (id=) — Markdown
// Everything exported is computed from published use cases only.

function csv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
}

function respond(body: string, filename: string, type: string) {
  return new NextResponse(body, { headers: { "Content-Type": `${type}; charset=utf-8`, "Content-Disposition": `attachment; filename="${filename}"` } });
}

const TF: Record<string, string> = { near: "Near-term (0–2 yr)", mid: "Mid-term (2–5 yr)", long: "Long-term (5+ yr)" };

export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const format = req.nextUrl.searchParams.get("format") === "md" ? "md" : "csv";
  const user = await getSessionUserFromRequest(req);
  const stamp = new Date().toISOString().slice(0, 10);

  if (kind === "gaps" || kind === "roadmap") {
    const gaps = (await listGaps()).map((g) => ({ g, s: scoreGap(g.aggregatesParsed, DEFAULT_WEIGHTS) }));
    gaps.sort((a, b) => (b.g.priorityOverride ?? b.s.total) - (a.g.priorityOverride ?? a.s.total));
    await logAudit(user?.id, "export", kind, { format });
    if (kind === "gaps") {
      if (format === "csv") {
        const rows: (string | number | null)[][] = [["Gap ID", "Key", "Title", "Category", "Status", "Score", "Manual override", "Override justification", "Confidence", "Supporting use cases (most critical)", "Category-only evidence", "Sectors", "AI technologies", "Safety-critical", "Near", "Mid", "Long", "Decided timeframe", "Representative statement"]];
        for (const { g, s } of gaps) {
          const a = g.aggregatesParsed;
          rows.push([g.id, g.key, g.title, categoryLabel(g.category), g.status, s.total, g.priorityOverride, g.overrideJustification, s.confidence, a.supportCount, a.categoryCount, (a.sectors ?? []).map((k) => optionLabel("businessSector", k)).join("; "), (a.aiTypes ?? []).map((k) => optionLabel("aiTechnologyType", k)).join("; "), a.safetyCritical, a.timeframes?.near, a.timeframes?.mid, a.timeframes?.long, g.decidedTimeframe ? TF[g.decidedTimeframe] : "", g.description]);
        }
        return respond(csv(rows), `standards-gap-assessment-${stamp}.csv`, "text/csv");
      }
      const md = [`# Standards Gap Assessment`, ``, `Generated ${stamp} from the AI4M Use Case Repository (published use cases only). Scores are decision support under the default weights; manual overrides are shown with their justification.`, ``];
      for (const { g, s } of gaps) {
        const a = g.aggregatesParsed;
        md.push(`## ${g.title}`, ``, `- Category: ${categoryLabel(g.category)} · Status: ${g.status} · Score: ${s.total}${g.priorityOverride != null ? ` (manual override ${g.priorityOverride}: ${g.overrideJustification})` : ""} · Confidence: ${s.confidence} (${s.confidenceReason})`, `- Supporting use cases: ${a.supportCount} most-critical, ${a.categoryCount} category-only · Sectors: ${(a.sectors ?? []).map((k) => optionLabel("businessSector", k)).join(", ")} · AI: ${(a.aiTypes ?? []).map((k) => optionLabel("aiTechnologyType", k)).join(", ")}`, `- Urgency votes: near ${a.timeframes?.near ?? 0}, mid ${a.timeframes?.mid ?? 0}, long ${a.timeframes?.long ?? 0}${g.decidedTimeframe ? ` · Decided: ${TF[g.decidedTimeframe]}` : ""}`, ``, `> ${g.description}`, ``, `Score breakdown: ${s.criteria.map((c) => `${c.key} ${c.value} × ${c.weight}`).join("; ")}`, ``);
      }
      return respond(md.join("\n"), `standards-gap-assessment-${stamp}.md`, "text/markdown");
    }
    // roadmap
    const byTf: Record<string, typeof gaps> = { near: [], mid: [], long: [] };
    for (const item of gaps) {
      const a = item.g.aggregatesParsed;
      const order: ("near" | "mid" | "long")[] = ["near", "mid", "long"];
      order.sort((x, y) => (a.timeframes?.[y] ?? 0) - (a.timeframes?.[x] ?? 0));
      const t = item.g.decidedTimeframe ?? order[0];
      byTf[t]?.push(item);
    }
    if (format === "csv") {
      const rows: (string | number | null)[][] = [["Timeframe", "Basis", "Gap", "Category", "Score", "Supporting use cases", "Status", "Decision note"]];
      for (const t of ["near", "mid", "long"]) for (const { g, s } of byTf[t]) rows.push([TF[t], g.decidedTimeframe ? "human decision" : "submitter votes", g.title, categoryLabel(g.category), s.total, g.aggregatesParsed.supportCount, g.status, g.decisionNote]);
      return respond(csv(rows), `standards-roadmap-${stamp}.csv`, "text/csv");
    }
    const md = [`# Standards Development Roadmap`, ``, `Generated ${stamp}. Timeframe = human decision where one exists, otherwise the majority of submitter votes. Every item links to its supporting use cases in the repository.`, ``];
    for (const t of ["near", "mid", "long"]) {
      md.push(`## ${TF[t]}`, ``);
      for (const { g, s } of byTf[t]) md.push(`- **${g.title}** (${categoryLabel(g.category)}; score ${s.total}; ${g.aggregatesParsed.supportCount} use cases; ${g.decidedTimeframe ? "decided" : "voted"})${g.decisionNote ? ` — ${g.decisionNote}` : ""}`);
      md.push(``);
    }
    return respond(md.join("\n"), `standards-roadmap-${stamp}.md`, "text/markdown");
  }

  if (kind === "landscape") {
    const o = await computeOverview();
    await logAudit(user?.id, "export", kind, { format });
    const sections: [string, { label: string; count: number }[]][] = [["Business sector", o.landscape.businessSector], ["Manufacturing function", o.landscape.subDomain], ["AI technology", o.landscape.aiTechnologyType], ["ISA-95 level", o.landscape.isa95Level], ["Maturity", o.landscape.maturity], ["Outcome", o.landscape.outcomeClassification], ["Standards used", o.standards.top], ["Standards reported insufficient", o.standards.insufficient], ["Gap categories", o.gaps.categories], ["Most critical gap", o.gaps.critical], ["Priority opportunity", o.gaps.priority], ["Barriers", o.adoption.barriers]];
    if (format === "csv") {
      const rows: (string | number)[][] = [["Dimension", "Value", "Use cases"]];
      for (const [name, list] of sections) for (const r of list) rows.push([name, r.label, r.count]);
      return respond(csv(rows), `standards-landscape-${stamp}.csv`, "text/csv");
    }
    const md = [`# AI Manufacturing Standards Landscape`, ``, `Generated ${stamp} from ${o.total} published use cases.`, ``];
    for (const [name, list] of sections) {
      md.push(`## ${name}`, ``, ...list.filter((r) => r.count > 0).map((r) => `- ${r.label}: ${r.count}`), ``);
    }
    return respond(md.join("\n"), `standards-landscape-${stamp}.md`, "text/markdown");
  }

  if (kind === "package") {
    const id = req.nextUrl.searchParams.get("id") ?? "";
    const pkg = await prisma.gapPackage.findFirst({ where: { gapId: id }, orderBy: { createdAt: "desc" } });
    if (!pkg) return NextResponse.json({ error: "No package generated for this gap yet." }, { status: 404 });
    const c = JSON.parse(pkg.content) as TechnicalPackage;
    const edits = parseEdits(pkg.reviewedContent);
    const reviews = parseReviews(pkg.sectionReviews);
    const d = effectiveDraft(c.draft, edits);
    const label = (key: (typeof DRAFT_SECTIONS)[number]["key"]) => {
      const p = sectionProvenance(key, reviews, edits);
      return p === "edited" ? "reviewer-edited" : p === "reviewed" ? "accepted by reviewer" : p === "needsWork" ? `NEEDS WORK${reviews[key]?.note ? `: ${reviews[key]!.note}` : ""}` : "AI draft, not yet reviewed";
    };
    await logAudit(user?.id, "export", `package:${id}`, { format: "md" });
    const q = (list: { ref: string; text: string }[]) => list.map((x) => `- (${x.ref}) ${x.text}`);
    const md = [
      `# Technical Contribution Package — ${c.gap.title}`,
      ``,
      `Generated ${c.generatedAt.slice(0, 10)} · gap category: ${c.gap.categoryLabel} · gap status: ${c.gap.status} · package status: ${PACKAGE_STATUS_LABELS[(pkg.status as PackageStatus) in PACKAGE_STATUS_LABELS ? (pkg.status as PackageStatus) : "draft"]}`,
      ``,
      `Review state of the drafted sections:`,
      ...DRAFT_SECTIONS.map((sec) => `- ${sec.label}: ${label(sec.key)}`),
      `Draft sections were produced with ${c.provenance ? `${c.provenance.provider} / ${c.provenance.model}` : "no model (unavailable)"} (prompt ${c.promptVersion}) and require human review before use as a standards contribution. Evidence sections are computed or quoted verbatim from the supporting use cases.`,
      ``,
      `## 1. Gap title`, c.gap.title, ``,
      `## 2. Problem statement (draft)`, d?.problemStatement ?? "_not drafted_", ``,
      `## 3. Manufacturing context (draft)`, d?.manufacturingContext ?? "_not drafted_", ``,
      `## 4. Affected industries (evidence)`, ...c.evidence.affectedIndustries.map((x) => `- ${x.label}: ${x.count}`), ``,
      `## 5. Relevant AI technologies (evidence)`, ...c.evidence.aiTechnologies.map((x) => `- ${x.label}: ${x.count}`), ``,
      `## 6. Supporting use cases (evidence)`, ...c.evidence.useCases.map((u) => `- ${u.ref}: ${u.title} — ${u.maturity}; ${u.outcome}; ${u.source} evidence (${u.confidence})`), ``,
      `## 7. Existing standards (evidence)`, ...c.evidence.existingStandards.map((s) => `- ${s.name} (${s.organization}${s.committee ? `, ${s.committee}` : ""}) — used by ${s.usedBy}${s.addressesCategory ? "; partially addresses this category" : ""}`), ``,
      `## 8. Existing standards limitations (submitters' words)`, ...q(c.evidence.limitations), ``,
      `## 9. Current industry workarounds (submitters' words)`, ...q(c.evidence.workarounds), ``,
      `## 10. Proposed standardization opportunity (draft)`, d?.proposedOpportunity ?? "_not drafted_", ``,
      `## 11. Potential scope (draft)`, d?.potentialScope ?? "_not drafted_", ``,
      `## 12. Potential technical requirements (draft — "should", for discussion)`, ...(d?.technicalRequirements ?? []).map((r) => `- ${r.statement} _(${r.rationale}; refs ${r.refs.join(", ")})_`), ``,
      `## 13. Relevant interfaces and data requirements (draft)`, d?.interfacesAndData ?? "_not drafted_", ``,
      `## 14. Potential performance metrics (draft)`, ...(d?.performanceMetrics ?? []).map((m) => `- ${m.metric}: ${m.definition} (refs ${m.refs.join(", ")})`), ``,
      `## 15. Potential test methods (draft)`, ...(d?.testMethods ?? []).map((m) => `- ${m.method}: ${m.description} (refs ${m.refs.join(", ")})`), ``,
      `## 16. Verification and validation considerations (draft)`, d?.verificationValidation ?? "_not drafted_", ``,
      `## 17. Uncertainty quantification considerations (draft)`, d?.uncertaintyQuantification ?? "_not drafted_", ``,
      `## 18. Safety and risk considerations (draft)`, d?.safetyAndRisk ?? "_not drafted_", ``,
      `## 19. Research and development needs`, `Submitters' words:`, ...q(c.evidence.rdNeeds), `Draft:`, ...(d?.researchNeeds ?? []).map((n) => `- ${n.need} (refs ${n.refs.join(", ")})`), ``,
      `## 20. Suggested timeframe`, `Submitter votes: near ${c.evidence.urgency.near}, mid ${c.evidence.urgency.mid}, long ${c.evidence.urgency.long}. Draft: ${d?.suggestedTimeframe ?? "_not drafted_"}`, ``,
      `## 21. Potential responsible SDOs or organizations`, `From the standards catalog: ${c.evidence.suggestedOrganizations.join("; ") || "none"}`, `Suggested by submitters:`, ...q(c.evidence.submitterSuggestedOrganizations), ``,
      `## Assumptions (draft)`, ...(d?.assumptions ?? []).map((a) => `- ${a}`), ``,
      `## Insufficient evidence (draft)`, ...(d?.insufficientEvidence ?? []).map((a) => `- ${a}`), ``,
      `## Committee briefing (draft)`, d?.committeeBriefing ?? "_not drafted_", ``,
    ];
    return respond(md.join("\n"), `technical-contribution-${id}-${stamp}.md`, "text/markdown");
  }

  return NextResponse.json({ error: "kind must be gaps, landscape, roadmap or package" }, { status: 400 });
}
