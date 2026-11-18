import type { GapPackage } from "@prisma/client";
import type { TechnicalPackage } from "@/lib/contributions";
import { parseEdits, parseReviews, type DraftEdits, type PackageStatus, type SectionReviews } from "@/lib/packageReview";

export type SerializedPackage = {
  id: string;
  createdAt: string;
  provider: string;
  model: string;
  promptVersion: string;
  status: PackageStatus;
  reviewedAt: string | null;
  revisionOfId: string | null;
  edits: DraftEdits;
  reviews: SectionReviews;
  content: TechnicalPackage;
};

/** API/UI shape of a stored package: parsed content plus parsed review state. */
export function serializePackage(pkg: GapPackage): SerializedPackage {
  return {
    id: pkg.id,
    createdAt: pkg.createdAt.toISOString(),
    provider: pkg.provider,
    model: pkg.model,
    promptVersion: pkg.promptVersion,
    status: (["draft", "under_review", "approved"].includes(pkg.status) ? pkg.status : "draft") as PackageStatus,
    reviewedAt: pkg.reviewedAt ? pkg.reviewedAt.toISOString() : null,
    revisionOfId: pkg.revisionOfId,
    edits: parseEdits(pkg.reviewedContent),
    reviews: parseReviews(pkg.sectionReviews),
    content: JSON.parse(pkg.content) as TechnicalPackage,
  };
}
