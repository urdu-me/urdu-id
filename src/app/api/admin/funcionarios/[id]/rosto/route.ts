import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { faceTemplates, memberships } from "@/db/app-schema";
import { jsonError, jsonOk, requireApiMember } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/security";

type Params = { params: Promise<{ id: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Gestor apaga os modelos faciais de um funcionário para forçar novo cadastro. */
export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireApiMember(["owner", "admin"]);
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const { id } = await params;
  if (!UUID_RE.test(id)) return jsonError("Funcionário não encontrado.", 404);

  const [target] = await db
    .select()
    .from(memberships)
    .where(and(eq(memberships.id, id), eq(memberships.orgId, ctx.organization.id)))
    .limit(1);

  if (!target) return jsonError("Funcionário não encontrado.", 404);
  if (target.userId === ctx.userId) {
    return jsonError("Para apagar o seu próprio rosto, use a opção na tela de cadastro facial.", 422);
  }
  if (target.role === "owner" || (target.role === "admin" && ctx.membership.role !== "owner")) {
    return jsonError("Você não tem permissão para redefinir o rosto deste usuário.", 403);
  }

  await db
    .delete(faceTemplates)
    .where(and(eq(faceTemplates.orgId, ctx.organization.id), eq(faceTemplates.userId, target.userId)));

  await logAudit({
    orgId: ctx.organization.id,
    actorUserId: ctx.userId,
    action: "rosto.redefinido",
    entityType: "face_template",
    entityId: target.userId,
    metadata: { membershipId: target.id },
    ipAddress: getClientIp(request.headers),
  });

  return jsonOk({ ok: true });
}
