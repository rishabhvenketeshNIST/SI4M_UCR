// Controlled vocabularies now live in src/lib/formDefinition.ts (form v7).
// This module keeps the workflow status vocabularies and the small
// `TaxonomyTerm` / `labelFor` helpers that the generic input components use.

import type { Option } from "@/lib/formDefinition";

export type TaxonomyTerm = Option;

// Use-case publication workflow (see src/lib/useCaseWorkflow.ts):
//   draft     — only the owner (and admins) can see it; freely editable
//   pending   — submitted for approval; visible to owner + admins
//   published — approved by an admin; public
export const USE_CASE_STATUSES = ["draft", "pending", "published"] as const;
export type UseCaseStatus = (typeof USE_CASE_STATUSES)[number];

export const REVISION_STATUSES = ["draft", "pending", "approved", "rejected"] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

/** Looks up a label for a key; falls back to the raw value itself so
 *  free-text "Other:" entries still render sensibly. */
export function labelFor(terms: TaxonomyTerm[], key: string): string {
  return terms.find((t) => t.key === key)?.label ?? key;
}
