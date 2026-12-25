import { eq } from "drizzle-orm";
import { db } from "@/db";
import { workSites } from "@/db/app-schema";
import { jsonError, jsonOk, readJson, requireApiMember } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/security";
import { firstIssueMessage, workSiteSchema } from "@/lib/validation";

/** Cadastra um local de trabalho (geocerca) na empresa. */
export async function POST(request: Request) {
  const auth = await requireApiMember(["owner", "admin"]);
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = workSiteSchema.safeParse(body.data);
  if (!parsed.success) return jsonError(firstIssueMessage(parsed.error), 422);
  const data = parsed.data;

  const [site] = await db
    .insert(workSites)
    .values({
      orgId: ctx.organization.id,
      name: data.name,
      address: data.address ?? null,
      latitude: data.latitude,
      longitude: data.longitude,
      radiusMeters: data.radiusMeters,
      active: data.active ?? true,
    })
    .returning();

  await logAudit({
    orgId: ctx.organization.id,
    actorUserId: ctx.userId,
    action: "local.criado",
    entityType: "work_site",
    entityId: site.id,
    metadata: { name: site.name, latitude: site.latitude, longitude: site.longitude, radiusMeters: site.radiusMeters },
    ipAddress: getClientIp(request.headers),
  });

  return jsonOk({ site }, 201);
}

/** Lista locais da empresa (usado para atualização da tela). */
export async function GET() {
  const auth = await requireApiMember(["owner", "admin"]);
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const sites = await db
    .select()
    .from(workSites)
    .where(eq(workSites.orgId, ctx.organization.id))
    .orderBy(workSites.name);

  return jsonOk({ sites });
}

export const dynamic = "force-dynamic";
