import { eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, organizations } from "@/db/app-schema";
import { enforceRateLimit, jsonError, jsonOk, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { getServerSession } from "@/lib/session";
import { getClientIp, generateJoinCode } from "@/lib/security";
import { createOrgSchema, firstIssueMessage } from "@/lib/validation";
import { DEFAULT_TIMEZONE } from "@/lib/time";

/** Cria a empresa (tenant) e vincula o usuário logado como dono. */
export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) return jsonError("Faça login para continuar.", 401);
  const userId = session.user.id;

  const limited = enforceRateLimit(`empresa:criar:${userId}`, 5, 60_000);
  if (limited) return limited;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = createOrgSchema.safeParse(body.data);
  if (!parsed.success) return jsonError(firstIssueMessage(parsed.error), 422);

  // MVP: um usuário pertence a uma única empresa.
  const existing = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(eq(memberships.userId, userId))
    .limit(1);
  if (existing[0]) {
    return jsonError("Você já está vinculado a uma empresa.", 409, { code: "ALREADY_MEMBER" });
  }

  let joinCode = generateJoinCode();
  for (let attempt = 0; attempt < 8; attempt++) {
    const collision = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.joinCode, joinCode))
      .limit(1);
    if (!collision[0]) break;
    joinCode = generateJoinCode();
  }

  const orgId = await db.transaction(async (tx) => {
    const [org] = await tx
      .insert(organizations)
      .values({
        name: parsed.data.name,
        timezone: parsed.data.timezone ?? DEFAULT_TIMEZONE,
        joinCode,
      })
      .returning({ id: organizations.id });

    await tx.insert(memberships).values({
      orgId: org.id,
      userId,
      role: "owner",
    });

    return org.id;
  });

  await logAudit({
    orgId,
    actorUserId: userId,
    action: "empresa.criada",
    entityType: "organization",
    entityId: orgId,
    metadata: { name: parsed.data.name },
    ipAddress: getClientIp(request.headers),
  });

  return jsonOk({ orgId }, 201);
}
