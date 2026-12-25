import { and, asc, desc, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { faceTemplates, timeRecords, workSites } from "@/db/app-schema";
import type { PunchType } from "@/db/app-schema";
import { enforceRateLimit, jsonError, jsonOk, readJson, requireApiMember } from "@/lib/api";
import {
  CLOCK_DRIFT_ALERT_SECONDS,
  DUPLICATE_PUNCH_WINDOW_SECONDS,
  PUNCH_LABELS,
} from "@/lib/constants";
import { isValidDescriptor, isValidGeometry, matchFace } from "@/lib/face";
import { evaluateLocation } from "@/lib/geo";
import {
  computeRecordHash,
  consumeTokenNonce,
  getClientIp,
  verifySignedToken,
} from "@/lib/security";
import { dayRangeUtc, computeDriftSeconds, nextPunchType } from "@/lib/time";
import { firstIssueMessage, punchSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const MAX_PUNCHES_PER_DAY = 16;

/**
 * Registra uma marcação de ponto.
 *
 * Garantias:
 * - horário SEMPRE do servidor (o relógio do celular é apenas comparado);
 * - rosto conferido no servidor contra os modelos cadastrados;
 * - desafio assinado, de uso único e curta validade;
 * - geocerca avaliada no servidor;
 * - registro encadeado por hash (integridade).
 */
export async function POST(request: Request) {
  const auth = await requireApiMember();
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const limited = enforceRateLimit(`ponto:registrar:${ctx.userId}`, 20, 60_000);
  if (limited) return limited;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = punchSchema.safeParse(body.data);
  if (!parsed.success) return jsonError(firstIssueMessage(parsed.error), 422);
  const data = parsed.data;

  if (!isValidDescriptor(data.descriptor)) {
    return jsonError("Captura facial inválida. Posicione o rosto e tente novamente.", 422, { code: "INVALID_DESCRIPTOR" });
  }
  if (data.geometry !== undefined && !isValidGeometry(data.geometry)) {
    return jsonError("Mapa geométrico inválido. Posicione o rosto e tente novamente.", 422, { code: "INVALID_GEOMETRY" });
  }

  const tokenCheck = verifySignedToken("face-punch", ctx.userId, data.challenge);
  if (!tokenCheck.ok) {
    return jsonError("Sessão de verificação expirada. Tente novamente.", 400, { code: "CHALLENGE_INVALID" });
  }
  if (!consumeTokenNonce(tokenCheck.payload)) {
    return jsonError("Este desafio já foi utilizado. Tente novamente.", 400, { code: "CHALLENGE_REUSED" });
  }

  if (!data.liveness.passed) {
    return jsonError("Não foi possível confirmar que é uma pessoa ao vivo. Olhe para a câmera e pisque quando solicitado.", 422, {
      code: "LIVENESS_FAILED",
    });
  }

  const orgId = ctx.organization.id;
  const userId = ctx.userId;

  const templates = await db
    .select({ id: faceTemplates.id, descriptor: faceTemplates.descriptor, geometry: faceTemplates.geometry })
    .from(faceTemplates)
    .where(and(eq(faceTemplates.orgId, orgId), eq(faceTemplates.userId, userId)));

  if (templates.length === 0) {
    return jsonError("Cadastre seu rosto antes de registrar o ponto.", 409, { code: "FACE_NOT_ENROLLED" });
  }

  const match = matchFace(data.descriptor, templates, { geometry: data.geometry ?? null });
  if (!match.matched) {
    const geometryFailed = match.geometryScore !== null && match.geometryThreshold !== null && match.geometryScore > match.geometryThreshold;
    return jsonError(
      geometryFailed
        ? "O mapa geométrico do rosto não confere com o cadastrado. Posicione o rosto de frente, com boa iluminação, e tente novamente."
        : "Rosto não reconhecido. Posicione o rosto na moldura, com boa iluminação, e tente novamente.",
      422,
      {
        code: "FACE_MISMATCH",
        score: match.score,
      },
    );
  }

  const serverNow = new Date();
  const clientReportedAt = data.clientTime ? new Date(data.clientTime) : null;
  const clockDriftSeconds = clientReportedAt ? computeDriftSeconds(clientReportedAt, serverNow) : null;

  const flags: string[] = [];
  if (clockDriftSeconds !== null && Math.abs(clockDriftSeconds) > CLOCK_DRIFT_ALERT_SECONDS) {
    flags.push("relogio_desajustado");
  }

  const assignedSiteId = ctx.membership.workSiteId;

  const activeSites = await db
    .select({
      id: workSites.id,
      name: workSites.name,
      latitude: workSites.latitude,
      longitude: workSites.longitude,
      radiusMeters: workSites.radiusMeters,
    })
    .from(workSites)
    .where(and(eq(workSites.orgId, orgId), eq(workSites.active, true)));

  // Funcionário vinculado a uma sede só registra ponto dentro da cerca dela.
  // Sem vínculo (dono, gestor ou funcionário sem sede fixa), valem todos os locais ativos.
  const sites = assignedSiteId ? activeSites.filter((s) => s.id === assignedSiteId) : activeSites;

  if (assignedSiteId && sites.length === 0 && ctx.organization.geofencePolicy !== "livre") {
    return jsonError(
      "O local de trabalho vinculado ao seu perfil está inativo ou foi removido. Fale com o seu gestor para atualizar o vínculo.",
      409,
      { code: "WORK_SITE_UNAVAILABLE" },
    );
  }

  const geo = evaluateLocation({
    location: data.location ?? null,
    sites,
    policy: ctx.organization.geofencePolicy,
  });

  if (!geo.allowed) {
    if (geo.status === "fora") {
      const gatedSite = assignedSiteId ? sites[0] : null;
      return jsonError(
        geo.distanceMeters !== null
          ? gatedSite
            ? `Você está fora da área permitida: a cerca de ${Math.round(geo.distanceMeters)} m de ${gatedSite.name}.`
            : `Você está fora da área permitida (a cerca de ${Math.round(geo.distanceMeters)} m do local mais próximo).`
          : "Você está fora da área permitida para registro de ponto.",
        422,
        { code: "OUTSIDE_GEOFENCE" },
      );
    }
    return jsonError(
      "Não foi possível confirmar sua localização. Ative a localização do aparelho e tente novamente.",
      422,
      { code: "LOCATION_REQUIRED" },
    );
  }
  for (const flag of geo.flags) {
    if (!flags.includes(flag)) flags.push(flag);
  }

  const ipAddress = getClientIp(request.headers);
  const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;

  const outcome = await db.transaction(async (tx) => {
    // Serializa marcações do mesmo funcionário para manter a cadeia de hash íntegra.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);

    const { start, end } = dayRangeUtc(ctx.organization.timezone, serverNow);
    const todays = await tx
      .select({ id: timeRecords.id, type: timeRecords.type, recordedAt: timeRecords.recordedAt })
      .from(timeRecords)
      .where(
        and(
          eq(timeRecords.orgId, orgId),
          eq(timeRecords.userId, userId),
          gte(timeRecords.recordedAt, start),
          lt(timeRecords.recordedAt, end),
        ),
      )
      .orderBy(asc(timeRecords.recordedAt), asc(timeRecords.createdAt));

    if (todays.length >= MAX_PUNCHES_PER_DAY) {
      return { kind: "limit" as const };
    }

    const type: PunchType = data.type ?? nextPunchType(todays);

    const duplicate = todays.find(
      (r) =>
        r.type === type &&
        serverNow.getTime() - new Date(r.recordedAt).getTime() < DUPLICATE_PUNCH_WINDOW_SECONDS * 1000,
    );
    if (duplicate) {
      return { kind: "duplicate" as const, type };
    }

    const last = await tx
      .select({ hash: timeRecords.hash })
      .from(timeRecords)
      .where(and(eq(timeRecords.orgId, orgId), eq(timeRecords.userId, userId)))
      .orderBy(desc(timeRecords.recordedAt), desc(timeRecords.createdAt))
      .limit(1);

    const prevHash = last[0]?.hash ?? null;
    const latitude = data.location?.latitude ?? null;
    const longitude = data.location?.longitude ?? null;

    const hash = computeRecordHash({
      prevHash,
      orgId,
      userId,
      type,
      recordedAt: serverNow,
      latitude,
      longitude,
      faceScore: match.score,
    });

    const [row] = await tx
      .insert(timeRecords)
      .values({
        orgId,
        userId,
        workSiteId: geo.workSiteId,
        type,
        recordedAt: serverNow,
        clientReportedAt,
        clockDriftSeconds,
        latitude,
        longitude,
        accuracyMeters: data.location?.accuracyMeters ?? null,
        distanceMeters: geo.distanceMeters,
        locationStatus: geo.status,
        faceScore: match.score,
        faceThreshold: match.threshold,
        livenessMethod: data.liveness.method,
        livenessPassed: data.liveness.passed,
        flags,
        source: "pwa",
        ipAddress,
        userAgent,
        prevHash,
        hash,
      })
      .returning({
        id: timeRecords.id,
        type: timeRecords.type,
        recordedAt: timeRecords.recordedAt,
        locationStatus: timeRecords.locationStatus,
        distanceMeters: timeRecords.distanceMeters,
        flags: timeRecords.flags,
        faceScore: timeRecords.faceScore,
        hash: timeRecords.hash,
      });

    return {
      kind: "created" as const,
      row,
      nextType: nextPunchType([...todays, { type: row.type }]),
    };
  });

  if (outcome.kind === "limit") {
    return jsonError("Limite de marcações por dia atingido. Fale com o seu gestor.", 409, { code: "DAILY_LIMIT" });
  }
  if (outcome.kind === "duplicate") {
    return jsonError(
      `Você já registrou "${PUNCH_LABELS[outcome.type]}" há poucos segundos. Aguarde um instante.`,
      409,
      { code: "DUPLICATE_PUNCH" },
    );
  }

  return jsonOk(
    {
      record: {
        id: outcome.row.id,
        type: outcome.row.type,
        recordedAt: outcome.row.recordedAt,
        locationStatus: outcome.row.locationStatus,
        distanceMeters: outcome.row.distanceMeters,
        flags: outcome.row.flags,
        faceScore: outcome.row.faceScore,
      },
      nextType: outcome.nextType,
    },
    201,
  );
}
