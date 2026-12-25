import { db } from "@/db";
import { auditLogs } from "@/db/app-schema";

export type AuditEntry = {
  orgId: string | null;
  actorUserId: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
};

/** Registra evento de auditoria. Nunca deve derrubar a operação principal. */
export async function logAudit(entry: AuditEntry): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      orgId: entry.orgId,
      actorUserId: entry.actorUserId,
      action: entry.action,
      entityType: entry.entityType ?? null,
      entityId: entry.entityId ?? null,
      metadata: entry.metadata ?? null,
      ipAddress: entry.ipAddress ?? null,
    });
  } catch (error) {
    console.error("[audit] falha ao registrar evento", entry.action, error);
  }
}
