"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  FORM,
  emptyAnswers,
  getQuestion,
  isQuestionVisible,
  isSectionStarted,
  isSectionVisible,
  type Answers,
  type Section,
} from "@/lib/formDefinition";
import type { UseCaseAction } from "@/lib/validation";
import type { RevisionStatus, UseCaseStatus } from "@/lib/taxonomy";
import type { WorkflowSummary } from "@/lib/useCaseWorkflow";
import QuestionField from "@/components/QuestionField";
import WorkflowBanner from "@/components/WorkflowBanner";

// The collection form, rendered from src/lib/formDefinition.ts. Used for
// creating (POST) and editing (PUT); the server decides whether an edit
// updates the row or opens a revision (see src/app/api/use-cases/[id]).

export type FormContext = {
  status: UseCaseStatus;
  revisionStatus: RevisionStatus | null;
  workflow: WorkflowSummary | null;
  isAdmin: boolean;
};

type Props = {
  mode: "create" | "edit";
  useCaseId?: string;
  initial?: Answers;
  context?: FormContext;
  submitterLabel: string;
};

type Done = { id: string; title: string; revision: boolean; notified?: boolean };

function SectionHeader({ step, section, optional }: { step: number; section: Section; optional?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 px-2 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
        {step}
      </span>
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          {section.title}
          {optional && <span className="ml-2 text-xs font-normal uppercase tracking-wide text-slate-400">optional</span>}
        </h2>
        {section.hint && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{section.hint}</p>}
      </div>
    </div>
  );
}

export default function UseCaseForm({ mode, useCaseId: initialId, initial, context, submitterLabel }: Props) {
  const [answers, setAnswers] = useState<Answers>(() => ({ ...emptyAnswers(), ...(initial ?? {}) }));
  const [useCaseId, setUseCaseId] = useState<string | undefined>(initialId);
  const [opened, setOpened] = useState<Set<string>>(
    () => new Set(FORM.filter((s) => s.optional && initial && isSectionStarted(s, initial)).map((s) => s.id))
  );
  const [busy, setBusy] = useState<UseCaseAction | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [dirty, setDirty] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  const update = useCallback((id: string, value: unknown) => {
    setAnswers((a) => ({ ...a, [id]: value }));
    setDirty(true);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const status = context?.status ?? "draft";
  const revisionStatus = context?.revisionStatus ?? null;
  const isAdmin = context?.isAdmin ?? false;
  const editingPublished = mode === "edit" && status === "published";
  const buttons = useMemo(() => {
    if (editingPublished && isAdmin) return { draft: "Save changes (applies immediately)", submit: null as string | null };
    if (editingPublished) {
      return revisionStatus === "pending"
        ? { draft: "Save changes to pending revision", submit: null }
        : { draft: "Save as draft changes", submit: "Submit changes for approval" };
    }
    if (status === "pending") return { draft: "Save changes", submit: null };
    return { draft: "Save draft", submit: "Submit for approval" };
  }, [editingPublished, isAdmin, revisionStatus, status]);

  const errorList = useMemo(
    () =>
      Object.entries(errors)
        .filter(([, v]) => v && v.length > 0)
        .map(([key, v]) => ({ key, label: getQuestion(key)?.label ?? key, message: v[0] })),
    [errors]
  );

  async function save(action: UseCaseAction) {
    setBusy(action);
    setErrors({});
    setServerError(null);
    try {
      const res = await fetch(useCaseId ? `/api/use-cases/${useCaseId}` : "/api/use-cases", {
        method: useCaseId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, answers }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const fieldErrors = data?.issues?.fieldErrors as Record<string, string[]> | undefined;
        if (fieldErrors) {
          setErrors(fieldErrors);
          // Reveal optional sections that have errors so the user can see them.
          setOpened((prev) => {
            const next = new Set(prev);
            for (const key of Object.keys(fieldErrors)) {
              const s = FORM.find((sec) => sec.questions.some((q) => q.id === key));
              if (s?.optional) next.add(s.id);
            }
            return next;
          });
          setServerError(action === "submit" ? "A few required answers are missing — see below." : "Some answers couldn't be saved — see below.");
          requestAnimationFrame(() => summaryRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
        } else {
          setServerError(data?.error || "Saving failed. Please try again.");
        }
        return;
      }
      const id: string = data.useCase.id;
      setDirty(false);
      setSavedAt(new Date());
      if (!useCaseId) {
        setUseCaseId(id);
        window.history.replaceState(null, "", `/use-cases/${id}/edit`);
      }
      if (action === "submit") {
        setDone({ id, title: data.useCase.title || String(answers.title ?? ""), revision: editingPublished, notified: data?.notification?.sent });
      }
    } catch {
      setServerError("Network error — please try again.");
    } finally {
      setBusy(null);
    }
  }

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">✓</div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{done.revision ? "Changes submitted for approval" : "Use case submitted for approval"}</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          &ldquo;{done.title}&rdquo; is now waiting for an admin to review it.{" "}
          {done.revision ? "The published version stays live until the changes are approved." : "It will appear in the public repository once approved."}{" "}
          {done.notified ? "The admin has been notified by email." : "It's in the admin's review queue; you'll be notified when there's a decision."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={`/use-cases/${done.id}`} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
            View use case
          </Link>
          <Link href="/my-use-cases" className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800">
            My use cases
          </Link>
          {!done.revision && (
            <Link href="/submit" className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800">
              Submit another
            </Link>
          )}
        </div>
      </div>
    );
  }

  const visibleSections = FORM.filter((s) => isSectionVisible(s, answers));

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 pb-28">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
            {mode === "create" ? "Submit a use case" : editingPublished ? "Edit published use case" : "Edit use case"}
          </h1>
          <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">
            {mode === "create"
              ? "Describe one deployment, pilot or experiment with AI in manufacturing. The core survey takes about 10 minutes; save a draft at any time and submit when it's ready — an admin reviews it before it's published."
              : editingPublished && !isAdmin
                ? "Your changes are saved separately from the published version and go live once an admin approves them."
                : "Changes are saved to this use case. Submit it for approval when it's ready."}
          </p>
        </div>
        <span className="mt-1 shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{submitterLabel}</span>
      </div>

      {context?.workflow && useCaseId && (
        <div className="mt-5">
          <WorkflowBanner workflow={context.workflow} useCaseId={useCaseId} />
        </div>
      )}

      <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
        Fields marked <span className="font-semibold text-red-500">*</span> are required to submit for approval (not to save a draft). Checkbox questions accept several answers; add anything missing in the &ldquo;Other&rdquo; box.
      </p>

      <div ref={summaryRef} className="scroll-mt-24">
        {serverError && (
          <div className="mt-6 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300" role="alert">
            <p className="font-medium">{serverError}</p>
            {errorList.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-5">
                {errorList.map((item) => (
                  <li key={item.key}>
                    <a href={`#field-${item.key}`} className="underline">
                      {item.label}
                    </a>
                    : {item.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          save(buttons.submit ? "submit" : "draft");
        }}
        className="mt-8 space-y-12"
      >
        {visibleSections.map((section, i) => {
          const isOptional = !!section.optional;
          const isOpen = !isOptional || opened.has(section.id);
          const started = isOptional && isSectionStarted(section, answers);
          const enforce = !isOptional || (section.requireIfStarted && started);
          return (
            <section key={section.id} className="space-y-6">
              <SectionHeader step={i + 1} section={section} optional={isOptional} />
              {!isOpen ? (
                <button
                  type="button"
                  onClick={() => setOpened((p) => new Set(p).add(section.id))}
                  className="w-full rounded-md border border-dashed border-slate-300 px-4 py-3 text-sm font-medium text-slate-600 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-400"
                >
                  + Add {section.title.toLowerCase()}
                </button>
              ) : (
                <>
                  {section.requireIfStarted && isOptional && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">Once you start this section, its starred questions are required to submit.</p>
                  )}
                  {section.questions
                    .filter((q) => isQuestionVisible(q, answers))
                    .map((q) => (
                      <QuestionField
                        key={q.id}
                        question={q}
                        value={answers[q.id]}
                        onChange={(v) => update(q.id, v)}
                        error={errors[q.id]?.[0]}
                        required={!!q.required && enforce}
                      />
                    ))}
                </>
              )}
            </section>
          );
        })}

        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {dirty ? "Unsaved changes" : savedAt ? `Saved ${savedAt.toLocaleTimeString()}` : useCaseId ? "No unsaved changes" : "Not saved yet"}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => save("draft")}
                disabled={!!busy}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800"
              >
                {busy === "draft" ? "Saving…" : buttons.draft}
              </button>
              {buttons.submit && (
                <button type="submit" disabled={!!busy} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60">
                  {busy === "submit" ? "Submitting…" : buttons.submit}
                </button>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
