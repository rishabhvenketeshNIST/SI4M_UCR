// Email notifications. Sends via SMTP (nodemailer) when configured;
// otherwise logs the message to the server console and the triggering
// action still completes — the admin queue at /admin shows everything
// either way. Same graceful-degradation pattern as src/lib/llm.ts: a
// missing external dependency shouldn't break the feature, just the
// notification.
//
// Configure with SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM /
// SMTP_SECURE in .env (see README "Accounts" and "Approval workflow").

import nodemailer from "nodemailer";
import { getAdminEmail } from "@/lib/auth";

export type EmailResult = { sent: boolean; reason?: string };

function isConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function sendMail(message: { to: string; subject: string; text: string }): Promise<EmailResult> {
  if (!message.to) return { sent: false, reason: "no recipient configured (ADMIN_EMAIL unset)" } as EmailResult;
  if (!isConfigured()) {
    console.log(
      `[email not configured — set SMTP_HOST/SMTP_USER/SMTP_PASS in .env to send this for real]\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}`
    );
    return { sent: false, reason: "SMTP is not configured (see .env) — the item is still recorded and visible at /admin." };
  }

  try {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === "true",
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
    return { sent: true };
  } catch (err) {
    console.error(`Failed to send email "${message.subject}":`, err);
    return { sent: false, reason: "Email send failed (see server logs) — the item is still recorded and visible at /admin." };
  }
}

// ---------------------------------------------------------------------
// Account requests
// ---------------------------------------------------------------------

export async function sendAccountRequestEmail(applicant: {
  name: string;
  email: string;
  organization?: string | null;
}): Promise<EmailResult> {
  const body = [
    `${applicant.name} <${applicant.email}> requested an account on the AI4M Use Case Repository.`,
    applicant.organization ? `Organization: ${applicant.organization}` : null,
    "",
    "Review and approve or deny this request from the admin panel: /admin",
  ]
    .filter(Boolean)
    .join("\n");

  return sendMail({ to: getAdminEmail(), subject: `AI4M UCR: account request from ${applicant.name}`, text: body });
}

// ---------------------------------------------------------------------
// Use-case approval workflow
// ---------------------------------------------------------------------

export type ReviewKind = "submission" | "revision";

/** Tells the admin a use case (or a change to a published one) is waiting
 *  for review. `reviewUrl` is absolute (built from the request origin). */
export async function sendUseCaseReviewRequestEmail(input: {
  kind: ReviewKind;
  title: string;
  submitterName: string;
  submitterEmail: string;
  submitterOrg?: string | null;
  reviewUrl: string;
}): Promise<EmailResult> {
  const what = input.kind === "submission" ? "a new use case" : "changes to a published use case";
  const body = [
    `${input.submitterName} <${input.submitterEmail}>${input.submitterOrg ? ` (${input.submitterOrg})` : ""} submitted ${what} for approval:`,
    "",
    `  "${input.title}"`,
    "",
    `Review it here: ${input.reviewUrl}`,
    "",
    input.kind === "submission"
      ? "Approving publishes the use case; requesting changes sends it back to the submitter as a draft with your note."
      : "Approving applies the changes to the published use case; rejecting leaves the published version unchanged and shows the submitter your note.",
  ].join("\n");

  const subject =
    input.kind === "submission"
      ? `AI4M UCR: use case awaiting approval — ${input.title}`
      : `AI4M UCR: changes awaiting approval — ${input.title}`;

  return sendMail({ to: getAdminEmail(), subject, text: body });
}

/** Tells the submitter what the admin decided. */
export async function sendUseCaseDecisionEmail(input: {
  to: string;
  kind: ReviewKind;
  title: string;
  decision: "approved" | "rejected";
  note?: string | null;
  url: string;
}): Promise<EmailResult> {
  const approved = input.decision === "approved";
  const lines: string[] = [];

  if (input.kind === "submission") {
    lines.push(
      approved
        ? `Your use case "${input.title}" was approved and is now published in the AI4M Use Case Repository.`
        : `Your use case "${input.title}" was reviewed and sent back to you as a draft. Please revise it and submit again.`
    );
  } else {
    lines.push(
      approved
        ? `Your changes to "${input.title}" were approved and are now live.`
        : `Your changes to "${input.title}" were not approved. The published version is unchanged.`
    );
  }
  if (input.note) lines.push("", "Reviewer's note:", input.note);
  lines.push("", approved ? `View it: ${input.url}` : `Open it: ${input.url}`);

  const subject = approved
    ? `AI4M UCR: ${input.kind === "submission" ? "use case published" : "changes approved"} — ${input.title}`
    : `AI4M UCR: ${input.kind === "submission" ? "changes requested" : "changes not approved"} — ${input.title}`;

  return sendMail({ to: input.to, subject, text: lines.join("\n") });
}
