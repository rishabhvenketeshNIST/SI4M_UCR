// Server-side rules for the use-case publication workflow.
//
//   draft ──submit──▶ pending ──approve──▶ published
//     ▲                 │ reject (with note)          │ owner edits
//     └─────────────────┘                             ▼
//                                   UseCaseRevision: draft ─▶ pending ─▶ approved (applied) | rejected
//
// Only "published" use cases are public. An owner can always see and edit
// their own use case; while it's a draft or pending, edits change the row
// directly and (re)submitting flips it to pending. Once published, edits are
// held in an open revision (one at a time) until an admin approves them, so
// the public record never changes without review. Admins see everything and
// are the only ones who can approve or reject.
//
// Everything here is enforced server-side in the API routes — the UI only
// mirrors these rules for display.

import type { User, UseCase, UseCaseRevision } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isAdmin, isApprovedUser } from "@/lib/auth";
import type { RevisionStatus, UseCaseStatus } from "@/lib/taxonomy";

export const PUBLISHED_WHERE = { status: "published" } as const;
export const OPEN_REVISION_STATUSES: RevisionStatus[] = ["draft", "pending"];

type Ownable = Pick<UseCase, "submittedByUserId" | "status">;

export function isOwner(uc: Ownable, user: User | null): boolean {
  return !!user && !!uc.submittedByUserId && uc.submittedByUserId === user.id;
}

/** Who may read a use case: everyone once published; otherwise owner/admin. */
export function canViewUseCase(uc: Ownable, user: User | null): boolean {
  if (uc.status === "published") return true;
  return isAdmin(user) || (isApprovedUser(user) && isOwner(uc, user));
}

/** Who may change a use case (directly, or via a revision once published). */
export function canEditUseCase(uc: Ownable, user: User | null): boolean {
  return isAdmin(user) || (isApprovedUser(user) && isOwner(uc, user));
}

export type ListScope = "public" | "mine" | "all";

/** The visibility half of a list query's `where`. Returns null when the
 *  caller isn't allowed to use that scope at all. */
export function visibilityWhere(scope: ListScope, user: User | null): Record<string, unknown> | null {
  switch (scope) {
    case "public":
      return { ...PUBLISHED_WHERE };
    case "mine":
      return isApprovedUser(user) ? { submittedByUserId: user.id } : null;
    case "all":
      return isAdmin(user) ? {} : null;
  }
}

export async function getOpenRevision(useCaseId: string): Promise<UseCaseRevision | null> {
  return prisma.useCaseRevision.findFirst({
    where: { useCaseId, status: { in: OPEN_REVISION_STATUSES } },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getLatestRevision(useCaseId: string): Promise<UseCaseRevision | null> {
  return prisma.useCaseRevision.findFirst({ where: { useCaseId }, orderBy: { updatedAt: "desc" } });
}

// ---------------------------------------------------------------------
// Display summary — one place that turns (status, latest revision) into the
// badge the owner/admin sees, so the list, detail and edit pages agree.
// ---------------------------------------------------------------------

export type WorkflowTone = "gray" | "amber" | "green" | "red";

export type WorkflowSummary = {
  status: UseCaseStatus;
  revisionStatus: RevisionStatus | null;
  /** Short badge text, e.g. "Pending approval". */
  label: string;
  /** One-sentence explanation for the owner. */
  detail: string;
  tone: WorkflowTone;
  /** The reviewer's note from the most recent decision, if it's still relevant. */
  note: string | null;
  /** Whether the owner can submit something right now (a draft, or a draft revision). */
  canSubmit: boolean;
  /** Whether there's a pending item the owner could withdraw. */
  canWithdraw: boolean;
};

export type RevisionSummaryInput = Pick<UseCaseRevision, "status" | "reviewNote"> | null;

export function summarizeWorkflow(
  uc: Pick<UseCase, "status" | "reviewNote">,
  latestRevision: RevisionSummaryInput
): WorkflowSummary {
  const status = uc.status as UseCaseStatus;

  if (status === "draft") {
    if (uc.reviewNote) {
      return {
        status,
        revisionStatus: null,
        label: "Changes requested",
        detail: "An admin reviewed this submission and asked for changes. Edit it and submit again.",
        tone: "red",
        note: uc.reviewNote,
        canSubmit: true,
        canWithdraw: false,
      };
    }
    return {
      status,
      revisionStatus: null,
      label: "Draft",
      detail: "Only you can see this. Submit it for approval when it's ready.",
      tone: "gray",
      note: null,
      canSubmit: true,
      canWithdraw: false,
    };
  }

  if (status === "pending") {
    return {
      status,
      revisionStatus: null,
      label: "Pending approval",
      detail: "Submitted for approval. You can keep editing it until an admin reviews it.",
      tone: "amber",
      note: null,
      canSubmit: false,
      canWithdraw: true,
    };
  }

  // published
  const rev = latestRevision?.status as RevisionStatus | undefined;
  if (rev === "draft") {
    return {
      status,
      revisionStatus: "draft",
      label: "Published · draft changes",
      detail: "The published version is live. Your unsubmitted changes are only visible to you.",
      tone: "gray",
      note: null,
      canSubmit: true,
      canWithdraw: false,
    };
  }
  if (rev === "pending") {
    return {
      status,
      revisionStatus: "pending",
      label: "Published · changes pending approval",
      detail: "The published version stays live until an admin approves your changes.",
      tone: "amber",
      note: null,
      canSubmit: false,
      canWithdraw: true,
    };
  }
  if (rev === "rejected") {
    return {
      status,
      revisionStatus: "rejected",
      label: "Published · changes not approved",
      detail: "Your most recent changes were not approved. The published version is unchanged.",
      tone: "red",
      note: latestRevision?.reviewNote ?? null,
      canSubmit: false,
      canWithdraw: false,
    };
  }
  return {
    status,
    revisionStatus: rev ?? null,
    label: "Published",
    detail: "Publicly visible. Edits you make will be sent for approval before they go live.",
    tone: "green",
    note: null,
    canSubmit: false,
    canWithdraw: false,
  };
}
