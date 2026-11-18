import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { serializeUseCase } from "@/lib/serialize";
import { getSessionUser } from "@/lib/auth";
import { canEditUseCase, canViewUseCase, getLatestRevision, summarizeWorkflow } from "@/lib/useCaseWorkflow";
import UseCaseDetailView, { UseCaseHeader } from "@/components/UseCaseDetailView";
import WorkflowBanner from "@/components/WorkflowBanner";
import { buildApplicabilityView } from "@/lib/standardsMapping";
import StandardsApplicability from "@/components/StandardsApplicability";

export const dynamic = "force-dynamic";

export default async function UseCaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  const useCase = await prisma.useCase.findUnique({ where: { id } });
  // Drafts and pending submissions are invisible to everyone but their
  // owner and admins — same 404 as a non-existent id, so the URL leaks nothing.
  if (!useCase || !canViewUseCase(useCase, user)) notFound();

  const uc = serializeUseCase(useCase);
  const editable = canEditUseCase(useCase, user);
  const workflow = editable ? summarizeWorkflow(useCase, await getLatestRevision(id)) : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/browse" className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400">
          ← Back to browse
        </Link>
        {editable && (
          <div className="flex gap-2">
            <Link
              href="/my-use-cases"
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              My use cases
            </Link>
            <Link
              href={`/use-cases/${uc.id}/edit`}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Edit
            </Link>
          </div>
        )}
      </div>

      {workflow && (
        <div className="mt-4">
          <WorkflowBanner workflow={workflow} useCaseId={uc.id} />
        </div>
      )}

      <div className="mt-4">
        <UseCaseHeader uc={uc} />
      </div>

      <div className="mt-8">
        <UseCaseDetailView uc={uc} />
      </div>
      <div className="mt-6">
        <StandardsApplicability view={buildApplicabilityView(uc.answers)} useCaseId={uc.id} />
      </div>
    </div>
  );
}
