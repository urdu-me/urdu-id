import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { memberships, workSites } from "@/db/app-schema";
import { session } from "@/db/auth-schema";
import { jsonError, jsonOk, readJson, requireApiMember } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/security";
import { firstIssueMessage, updateEmployeeSchema } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Atualiza dados de um funcionário/gestor da empresa: cargo, matrícula,
 * setor, sede (local de trabalho), papel e ativação. Regras de hierarquia:
 * - ninguém altera o dono;
 * - gestor (admin) não altera outro gestor nem papéis;
 * - apenas o dono promove/rebaixa papéis;
 * - ninguém desativa a si mesmo.
 */
export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireApiMember(["owner", "admin"]);
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const { id } = await params;
  if (!UUID_RE.test(id)) return jsonError("Funcionário não encontrado.", 404);

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = updateEmployeeSchema.safeParse(body.data);
  if (!parsed.success) return jsonError(firstIssueMessage(parsed.error), 422);
  const data = parsed.data;

  const [target] = await db
    .select()
    .from(memberships)
    .where(and(eq(memberships.id, id), eq(memberships.orgId, ctx.organization.id)))
    .limit(1);

  if (!target) return jsonError("Funcionário não encontrado.", 404);

  if (target.userId === ctx.userId) {
    if (data.active === false) return jsonError("Você não pode desativar o seu próprio acesso.", 422);
    if (data.role !== undefined) return jsonError("Você não pode alterar o seu próprio papel.", 422);
  }
  if (target.role === "owner") {
    return jsonError("O dono da empresa não pode ser alterado por aqui.", 403);
  }
  if (target.role === "admin" && ctx.membership.role !== "owner") {
    return jsonError("Apenas o dono pode alterar outro gestor.", 403);
  }
  if (data.role !== undefined && ctx.membership.role !== "owner") {
    return jsonError("Apenas o dono pode alterar papéis.", 403);
  }

  const updates: Partial<typeof memberships.$inferInsert> = {};
  if (data.role !== undefined) updates.role = data.role;
  if (data.active !== undefined) updates.active = data.active;
  if (data.employeeCode !== undefined) updates.employeeCode = data.employeeCode;
  if (data.position !== undefined) updates.position = data.position;
  if (data.department !== undefined) updates.department = data.department;

  // Sede vinculada: precisa existir e pertencer à mesma empresa (multiempresa).
  if (data.workSiteId !== undefined) {
    if (data.workSiteId === null) {
      updates.workSiteId = null;
    } else {
      const [site] = await db
        .select({ id: workSites.id })
        .from(workSites)
        .where(and(eq(workSites.id, data.workSiteId), eq(workSites.orgId, ctx.organization.id)))
        .limit(1);
      if (!site) return jsonError("Local de trabalho não encontrado nesta empresa.", 422);
      updates.workSiteId = site.id;
    }
  }

  if (Object.keys(updates).length === 0) {
    return jsonError("Nenhuma alteração enviada.", 400);
  }

  const [updated] = await db
    .update(memberships)
    .set(updates)
    .where(and(eq(memberships.id, id), eq(memberships.orgId, ctx.organization.id), ne(memberships.role, "owner")))
    .returning();

  if (!updated) return jsonError("Funcionário não encontrado.", 404);

  // Ao desativar, derruba todas as sessões abertas do funcionário imediatamente.
  if (data.active === false) {
    await db.delete(session).where(eq(session.userId, target.userId));
  }

  await logAudit({
    orgId: ctx.organization.id,
    actorUserId: ctx.userId,
    action: "funcionario.atualizado",
    entityType: "membership",
    entityId: target.id,
    metadata: updates as Record<string, unknown>,
    ipAddress: getClientIp(request.headers),
  });

  return jsonOk({
    member: {
      id: updated.id,
      role: updated.role,
      active: updated.active,
      employeeCode: updated.employeeCode,
      position: updated.position,
      department: updated.department,
      workSiteId: updated.workSiteId,
    },
  });
}
