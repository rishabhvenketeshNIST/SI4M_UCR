import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser, isAdmin } from "@/lib/auth";
import { parseAnswers } from "@/lib/serialize";
import { canEditUseCase, canViewUseCase, getLatestRevision, summarizeWorkflow } from "@/lib/useCaseWorkflow";
import type { Answers } from "@/lib/formDefinition";
import type { RevisionStatus, UseCaseStatus } from "@/lib/taxonomy";
import UseCaseForm from "@/components/UseCaseForm";

export const dynamic = "force-dynamic";

// Edit page. Drafts and pending submissions edit the row itself. Published
// use cases are pre-filled from the open revision if there is one (so the
// owner can keep working on unsubmitted changes), otherwise from the
// published answers.
export default async function EditUseCasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  const useCase = await prisma.useCase.findUnique({ where: { id } });
  if (!useCase || !canViewUseCase(useCase, user) || !canEditUseCase(useCase, user)) notFound();

  const latest = await getLatestRevision(id);
  const open = latest && (latest.status === "draft" || latest.status === "pending") ? latest : null;

  let initial: Answers = parseAnswers(useCase.answers);
  if (open) initial = { ...initial, ...parseAnswers(open.data) };

  const admin = isAdmin(user);
  return (
    <UseCaseForm
      mode="edit"
      useCaseId={id}
      initial={initial}
      context={{
        status: useCase.status as UseCaseStatus,
        revisionStatus: (open?.status as RevisionStatus | undefined) ?? null,
        workflow: summarizeWorkflow(useCase, latest),
        isAdmin: admin,
      }}
      submitterLabel={admin && useCase.submittedByUserId !== user!.id ? `Editing as admin (${user!.name})` : `Editing as ${user!.name}`}
    />
  );
}
