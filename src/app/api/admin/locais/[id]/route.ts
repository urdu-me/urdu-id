import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { workSites } from "@/db/app-schema";
import { jsonError, jsonOk, readJson, requireApiMember } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/security";
import { firstIssueMessage, workSiteSchema } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Atualiza um local de trabalho. */
export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireApiMember(["owner", "admin"]);
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const { id } = await params;
  if (!UUID_RE.test(id)) return jsonError("Local não encontrado.", 404);

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = workSiteSchema.partial().safeParse(body.data);
  if (!parsed.success) return jsonError(firstIssueMessage(parsed.error), 422);
  const data = parsed.data;

  const updates: Partial<typeof workSites.$inferInsert> = {};
  if (data.name !== undefined) updates.name = data.name;
  if (data.address !== undefined) updates.address = data.address;
  if (data.latitude !== undefined) updates.latitude = data.latitude;
  if (data.longitude !== undefined) updates.longitude = data.longitude;
  if (data.radiusMeters !== undefined) updates.radiusMeters = data.radiusMeters;
  if (data.active !== undefined) updates.active = data.active;

  if (Object.keys(updates).length === 0) {
    return jsonError("Nenhuma alteração enviada.", 400);
  }

  const [site] = await db
    .update(workSites)
    .set(updates)
    .where(and(eq(workSites.id, id), eq(workSites.orgId, ctx.organization.id)))
    .returning();

  if (!site) return jsonError("Local não encontrado.", 404);

  await logAudit({
    orgId: ctx.organization.id,
    actorUserId: ctx.userId,
    action: "local.atualizado",
    entityType: "work_site",
    entityId: site.id,
    metadata: updates as Record<string, unknown>,
    ipAddress: getClientIp(request.headers),
  });

  return jsonOk({ site });
}

/** Remove um local (os registros antigos mantêm os dados de GPS, só perdem o vínculo). */
export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireApiMember(["owner", "admin"]);
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const { id } = await params;
  if (!UUID_RE.test(id)) return jsonError("Local não encontrado.", 404);

  const [site] = await db
    .delete(workSites)
    .where(and(eq(workSites.id, id), eq(workSites.orgId, ctx.organization.id)))
    .returning({ id: workSites.id, name: workSites.name });

  if (!site) return jsonError("Local não encontrado.", 404);

  await logAudit({
    orgId: ctx.organization.id,
    actorUserId: ctx.userId,
    action: "local.removido",
    entityType: "work_site",
    entityId: site.id,
    metadata: { name: site.name },
    ipAddress: getClientIp(request.headers),
  });

  return jsonOk({ ok: true });
}
