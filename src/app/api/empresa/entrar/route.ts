import { eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, organizations } from "@/db/app-schema";
import { enforceRateLimit, jsonError, jsonOk, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { getServerSession } from "@/lib/session";
import { getClientIp, normalizeJoinCode } from "@/lib/security";
import { firstIssueMessage, joinOrgSchema } from "@/lib/validation";

/** Funcionário entra na empresa usando o código de convite compartilhado pelo gestor. */
export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) return jsonError("Faça login para continuar.", 401);
  const userId = session.user.id;

  const limited = enforceRateLimit(`empresa:entrar:${userId}`, 10, 60_000);
  if (limited) return limited;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = joinOrgSchema.safeParse(body.data);
  if (!parsed.success) return jsonError(firstIssueMessage(parsed.error), 422);

  const existing = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(eq(memberships.userId, userId))
    .limit(1);
  if (existing[0]) {
    return jsonError("Você já está vinculado a uma empresa.", 409, { code: "ALREADY_MEMBER" });
  }

  const code = normalizeJoinCode(parsed.data.code);
  const [org] = await db
    .select({ id: organizations.id, name: organizations.name })
    .from(organizations)
    .where(eq(organizations.joinCode, code))
    .limit(1);

  if (!org) {
    return jsonError("Código da empresa não encontrado. Confira com o seu gestor.", 404, { code: "INVALID_CODE" });
  }

  const [membership] = await db
    .insert(memberships)
    .values({
      orgId: org.id,
      userId,
      role: "employee",
      employeeCode: parsed.data.employeeCode,
    })
    .returning({ id: memberships.id });

  await logAudit({
    orgId: org.id,
    actorUserId: userId,
    action: "membro.entrou",
    entityType: "membership",
    entityId: membership.id,
    metadata: { role: "employee" },
    ipAddress: getClientIp(request.headers),
  });

  return jsonOk({ ok: true, organizationName: org.name }, 201);
}
