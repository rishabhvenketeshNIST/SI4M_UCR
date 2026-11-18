import { prisma } from "@/lib/prisma";

/** Append-only audit trail for SDO decisions, rebuilds, generations and exports. */
export async function logAudit(userId: string | null | undefined, action: string, target?: string | null, detail?: unknown): Promise<void> {
  try {
    await prisma.auditEvent.create({
      data: { userId: userId ?? null, action, target: target ?? null, detail: detail === undefined ? null : JSON.stringify(detail).slice(0, 4000) },
    });
  } catch (err) {
    console.error("audit log failed:", err);
  }
}
