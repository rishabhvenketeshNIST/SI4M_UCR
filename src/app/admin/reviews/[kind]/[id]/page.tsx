import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser, isAdmin } from "@/lib/auth";
import { parseAnswers, serializeUseCase } from "@/lib/serialize";
import { applyAnswers, diffAnswers, type AnswerDiff } from "@/lib/useCaseData";
import UseCaseDetailView, { UseCaseHeader } from "@/components/UseCaseDetailView";
import ReviewActions from "./ReviewActions";

export const dynamic = "force-dynamic";

function DiffTable({ diffs }: { diffs: AnswerDiff[] }) {
  if (diffs.length === 0) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">No differences from the published version.</p>;
  }
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
          <tr>
            <th className="px-3 py-2 font-semibold">Field</th>
            <th className="px-3 py-2 font-semibold">Published</th>
            <th className="px-3 py-2 font-semibold">Proposed</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          {diffs.map((d) => (
            <tr key={d.key} className="align-top">
              <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">{d.label}</td>
              <td className="whitespace-pre-wrap px-3 py-2 text-red-800 line-through decoration-red-300 dark:text-red-200">{d.before || <span className="italic text-slate-400 no-underline">empty</span>}</td>
              <td className="whitespace-pre-wrap px-3 py-2 text-green-900 dark:text-green-200">{d.after || <span className="italic text-slate-400">empty</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function ReviewPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const user = await getSessionUser();
  if (!isAdmin(user)) notFound();
  const { kind, id } = await params;

  if (kind === "submission") {
    const useCase = await prisma.useCase.findUnique({ where: { id } });
    if (!useCase) notFound();
    const uc = serializeUseCase(useCase);
    const pending = useCase.status === "pending";

    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Link href="/admin" className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400">
          ← Back to admin
        </Link>
        <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-100">
          <span className="font-semibold">New use case submitted for approval</span> by {useCase.submitterName || "unknown"}
          {useCase.submitterOrg ? ` (${useCase.submitterOrg})` : ""}
          {useCase.submittedAt ? ` on ${useCase.submittedAt.toLocaleString()}` : ""}.
          {uc.answers.contactConsent === "yes" ? " The submitter agreed to follow-up contact." : " The submitter did not opt in to follow-up contact."}
          {!pending && <span className="ml-1 font-semibold">This submission is no longer pending (status: {useCase.status}).</span>}
        </div>
        {pending && (
          <div className="mt-4">
            <ReviewActions kind="submission" id={id} editHref={`/use-cases/${id}/edit`} />
          </div>
        )}
        <div className="mt-6">
          <UseCaseHeader uc={uc} />
        </div>
        <div className="mt-8">
          <UseCaseDetailView uc={uc} />
        </div>
      </div>
    );
  }

  if (kind === "revision") {
    const revision = await prisma.useCaseRevision.findUnique({
      where: { id },
      include: { useCase: true, createdBy: { select: { name: true, organization: true } } },
    });
    if (!revision) notFound();

    const published = serializeUseCase(revision.useCase);
    const proposedAnswers = { ...published.answers, ...parseAnswers(revision.data) };
    const proposed = applyAnswers(published, proposedAnswers);
    const diffs = diffAnswers(published.answers, proposedAnswers);
    const pending = revision.status === "pending";

    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Link href="/admin" className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400">
          ← Back to admin
        </Link>
        <div className="mt-4 rounded-lg border border-purple-200 bg-purple-50 px-4 py-3 text-sm text-purple-900 dark:border-purple-900 dark:bg-purple-950 dark:text-purple-100">
          <span className="font-semibold">Changes to a published use case</span> proposed by {revision.createdBy?.name || published.submitterName || "unknown"}
          {revision.createdBy?.organization ? ` (${revision.createdBy.organization})` : ""}
          {revision.submittedAt ? ` on ${revision.submittedAt.toLocaleString()}` : ""}. The published version stays live until you approve.{" "}
          <Link href={`/use-cases/${published.id}`} className="font-semibold underline">
            View published version
          </Link>
          {!pending && <span className="ml-1 font-semibold">This revision is no longer pending (status: {revision.status}).</span>}
        </div>
        {pending && (
          <div className="mt-4">
            <ReviewActions kind="revision" id={id} />
          </div>
        )}
        <h2 className="mt-8 text-lg font-semibold text-slate-900 dark:text-white">
          What changed ({diffs.length} field{diffs.length === 1 ? "" : "s"})
        </h2>
        <div className="mt-3">
          <DiffTable diffs={diffs} />
        </div>
        <details className="mt-8">
          <summary className="cursor-pointer text-lg font-semibold text-slate-900 dark:text-white">Full proposed version</summary>
          <div className="mt-4">
            <UseCaseHeader uc={proposed} />
          </div>
          <div className="mt-8">
            <UseCaseDetailView uc={proposed} />
          </div>
        </details>
      </div>
    );
  }

  notFound();
}
