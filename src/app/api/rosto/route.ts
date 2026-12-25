import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { faceTemplates, memberships } from "@/db/app-schema";
import { enforceRateLimit, jsonError, jsonOk, readJson, requireApiMember } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import {
  BIOMETRIC_CONSENT_VERSION,
  FACE_ENROLLMENT_SAMPLES,
  FACE_MODEL_VERSION,
} from "@/lib/constants";
import {
  areEnrollmentSamplesConsistent,
  isValidDescriptor,
  isValidGeometry,
} from "@/lib/face";
import { getClientIp } from "@/lib/security";
import { faceEnrollSchema, firstIssueMessage } from "@/lib/validation";

/**
 * Cadastra (ou recadastra) o mapa facial do próprio funcionário.
 * Os mapas chegam já calculados pelo navegador — o servidor não recebe
 * imagens, só vetores: descritor de aparência (128) + geometria (68 pontos).
 */
export async function POST(request: Request) {
  const auth = await requireApiMember();
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const limited = enforceRateLimit(`rosto:cadastrar:${ctx.userId}`, 10, 60_000);
  if (limited) return limited;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = faceEnrollSchema.safeParse(body.data);
  if (!parsed.success) return jsonError(firstIssueMessage(parsed.error), 422);

  const { descriptors, geometries, consentVersion } = parsed.data;
  if (consentVersion !== BIOMETRIC_CONSENT_VERSION) {
    return jsonError("O termo de consentimento foi atualizado. Recarregue a página e tente novamente.", 409, {
      code: "CONSENT_OUTDATED",
    });
  }
  if (!descriptors.every((d) => isValidDescriptor(d))) {
    return jsonError("Captura facial inválida. Refaça o cadastro.", 422, { code: "INVALID_DESCRIPTOR" });
  }
  if (descriptors.length !== FACE_ENROLLMENT_SAMPLES) {
    return jsonError(`São necessárias ${FACE_ENROLLMENT_SAMPLES} capturas faciais.`, 422, { code: "SAMPLES_REQUIRED" });
  }
  if (geometries) {
    if (geometries.length !== descriptors.length) {
      return jsonError("Envie um mapa geométrico para cada captura.", 422, { code: "GEOMETRY_REQUIRED" });
    }
    if (!geometries.every((g) => isValidGeometry(g))) {
      return jsonError("Mapa geométrico inválido. Refaça o cadastro.", 422, { code: "INVALID_GEOMETRY" });
    }
  }
  if (!areEnrollmentSamplesConsistent(descriptors, undefined, geometries)) {
    return jsonError(
      "As capturas não parecem ser da mesma pessoa. Tente novamente em um local bem iluminado.",
      422,
      { code: "INCONSISTENT_SAMPLES" },
    );
  }

  const now = new Date();
  const orgId = ctx.organization.id;
  const userId = ctx.userId;

  await db.transaction(async (tx) => {
    await tx.delete(faceTemplates).where(and(eq(faceTemplates.orgId, orgId), eq(faceTemplates.userId, userId)));
    await tx.insert(faceTemplates).values(
      descriptors.map((descriptor, index) => ({
        orgId,
        userId,
        descriptor,
        geometry: geometries?.[index] ?? null,
        modelVersion: FACE_MODEL_VERSION,
      })),
    );
    await tx
      .update(memberships)
      .set({
        biometricConsentAt: now,
        biometricConsentVersion: BIOMETRIC_CONSENT_VERSION,
        biometricConsentRevokedAt: null,
      })
      .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)));
  });

  await logAudit({
    orgId,
    actorUserId: userId,
    action: "rosto.cadastrado",
    entityType: "face_template",
    entityId: userId,
    metadata: { samples: descriptors.length, geometry: Boolean(geometries), consentVersion },
    ipAddress: getClientIp(request.headers),
  });

  return jsonOk({ ok: true, samples: descriptors.length }, 201);
}

/** Revoga o consentimento e apaga os modelos faciais do próprio usuário. */
export async function DELETE(request: Request) {
  const auth = await requireApiMember();
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const orgId = ctx.organization.id;
  const userId = ctx.userId;

  await db.transaction(async (tx) => {
    await tx.delete(faceTemplates).where(and(eq(faceTemplates.orgId, orgId), eq(faceTemplates.userId, userId)));
    await tx
      .update(memberships)
      .set({ biometricConsentRevokedAt: new Date() })
      .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)));
  });

  await logAudit({
    orgId,
    actorUserId: userId,
    action: "rosto.removido",
    entityType: "face_template",
    entityId: userId,
    ipAddress: getClientIp(request.headers),
  });

  return jsonOk({ ok: true });
}
