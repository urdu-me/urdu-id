import { eq, ne, and } from "drizzle-orm";
import { db } from "@/db";
import { organizations } from "@/db/app-schema";
import { jsonError, jsonOk, requireApiMember } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { generateJoinCode, getClientIp } from "@/lib/security";

/** Gera um novo código de convite, invalidando o anterior. */
export async function POST(request: Request) {
  const auth = await requireApiMember(["owner", "admin"]);
  if (auth.error) return auth.error;
  const { ctx } = auth;

  let joinCode = generateJoinCode();
  for (let attempt = 0; attempt < 8; attempt++) {
    const [collision] = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(and(eq(organizations.joinCode, joinCode), ne(organizations.id, ctx.organization.id)))
      .limit(1);
    if (!collision) break;
    joinCode = generateJoinCode();
  }

  const [org] = await db
    .update(organizations)
    .set({ joinCode })
    .where(eq(organizations.id, ctx.organization.id))
    .returning({ joinCode: organizations.joinCode });

  if (!org) return jsonError("Empresa não encontrada.", 404);

  await logAudit({
    orgId: ctx.organization.id,
    actorUserId: ctx.userId,
    action: "empresa.codigo_renovado",
    entityType: "organization",
    entityId: ctx.organization.id,
    ipAddress: getClientIp(request.headers),
  });

  return jsonOk({ joinCode: org.joinCode });
}
