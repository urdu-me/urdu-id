import { eq } from "drizzle-orm";
import { db } from "@/db";
import { organizations } from "@/db/app-schema";
import { jsonError, jsonOk, readJson, requireApiMember } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/security";
import { firstIssueMessage, orgSettingsSchema } from "@/lib/validation";

/** Atualiza configurações da empresa (nome, fuso e política de geocerca). */
export async function PATCH(request: Request) {
  const auth = await requireApiMember(["owner", "admin"]);
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = orgSettingsSchema.safeParse(body.data);
  if (!parsed.success) return jsonError(firstIssueMessage(parsed.error), 422);

  const [org] = await db
    .update(organizations)
    .set({
      name: parsed.data.name,
      timezone: parsed.data.timezone,
      geofencePolicy: parsed.data.geofencePolicy,
    })
    .where(eq(organizations.id, ctx.organization.id))
    .returning({
      id: organizations.id,
      name: organizations.name,
      timezone: organizations.timezone,
      geofencePolicy: organizations.geofencePolicy,
    });

  await logAudit({
    orgId: ctx.organization.id,
    actorUserId: ctx.userId,
    action: "empresa.configurada",
    entityType: "organization",
    entityId: ctx.organization.id,
    metadata: parsed.data,
    ipAddress: getClientIp(request.headers),
  });

  return jsonOk({ organization: org });
}
