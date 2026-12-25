import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { faceTemplates } from "@/db/app-schema";
import { enforceRateLimit, jsonError, jsonOk, requireApiMember } from "@/lib/api";
import { createSignedToken } from "@/lib/security";

export const dynamic = "force-dynamic";

/**
 * Emite um desafio assinado e de curta validade para registrar o ponto.
 * Exige que o funcionário já tenha o rosto cadastrado.
 */
export async function POST() {
  const auth = await requireApiMember();
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const limited = enforceRateLimit(`ponto:desafio:${ctx.userId}`, 30, 60_000);
  if (limited) return limited;

  const [template] = await db
    .select({ id: faceTemplates.id })
    .from(faceTemplates)
    .where(and(eq(faceTemplates.orgId, ctx.organization.id), eq(faceTemplates.userId, ctx.userId)))
    .limit(1);

  if (!template) {
    return jsonError("Cadastre seu rosto antes de registrar o ponto.", 409, { code: "FACE_NOT_ENROLLED" });
  }

  const challenge = createSignedToken("face-punch", ctx.userId, 90);
  return jsonOk({ challenge, expiresInSeconds: 90 });
}
