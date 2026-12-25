import { and, asc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { timeRecords, workSites } from "@/db/app-schema";
import { user } from "@/db/auth-schema";
import { jsonError, requireApiMember } from "@/lib/api";
import {
  FLAG_LABELS,
  LOCATION_STATUS_LABELS,
  PUNCH_LABELS,
} from "@/lib/constants";
import { toCsv } from "@/lib/security";
import { dateKeyInTz, dayRangeUtcFromKey, formatClock, formatDateShort } from "@/lib/time";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Id do usuário no Better Auth (alfanumérico), não o id (UUID) do vínculo. */
const USER_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_RANGE_MS = 366 * 24 * 60 * 60 * 1000;

/** Exporta os registros de ponto do período em CSV (compatível com Excel pt-BR). */
export async function GET(request: Request) {
  const auth = await requireApiMember(["owner", "admin"]);
  if (auth.error) return auth.error;
  const { ctx } = auth;

  const url = new URL(request.url);
  const tz = ctx.organization.timezone;
  const todayKey = dateKeyInTz(new Date(), tz);

  const fromParam = url.searchParams.get("from");
  const toParam = url.searchParams.get("to");
  const employeeId = url.searchParams.get("funcionario");

  const fromKey = fromParam && DATE_RE.test(fromParam) ? fromParam : `${todayKey.slice(0, 8)}01`;
  const toKey = toParam && DATE_RE.test(toParam) ? toParam : todayKey;

  const fromRange = dayRangeUtcFromKey(tz, fromKey);
  const toRange = dayRangeUtcFromKey(tz, toKey);
  if (!fromRange || !toRange) return jsonError("Período inválido.", 400);
  if (toRange.start < fromRange.start) return jsonError("A data final deve ser igual ou posterior à inicial.", 400);
  if (toRange.end.getTime() - fromRange.start.getTime() > MAX_RANGE_MS) {
    return jsonError("O período máximo para exportação é de 366 dias.", 400);
  }
  if (employeeId && !USER_ID_RE.test(employeeId)) {
    return jsonError("Funcionário inválido.", 400);
  }

  const conditions = [
    eq(timeRecords.orgId, ctx.organization.id),
    gte(timeRecords.recordedAt, fromRange.start),
    lt(timeRecords.recordedAt, toRange.end),
    ...(employeeId ? [eq(timeRecords.userId, employeeId)] : []),
  ];

  const rows = await db
    .select({
      recordedAt: timeRecords.recordedAt,
      type: timeRecords.type,
      employeeName: user.name,
      employeeEmail: user.email,
      userId: timeRecords.userId,
      siteName: workSites.name,
      locationStatus: timeRecords.locationStatus,
      distanceMeters: timeRecords.distanceMeters,
      accuracyMeters: timeRecords.accuracyMeters,
      faceScore: timeRecords.faceScore,
      faceThreshold: timeRecords.faceThreshold,
      livenessPassed: timeRecords.livenessPassed,
      flags: timeRecords.flags,
      ipAddress: timeRecords.ipAddress,
      hash: timeRecords.hash,
    })
    .from(timeRecords)
    .innerJoin(user, eq(timeRecords.userId, user.id))
    .leftJoin(workSites, eq(timeRecords.workSiteId, workSites.id))
    .where(and(...conditions))
    .orderBy(asc(timeRecords.recordedAt));

  const filtered = rows;

  const header = [
    "Data",
    "Hora",
    "Funcionário",
    "E-mail",
    "Tipo",
    "Local",
    "Status da localização",
    "Distância (m)",
    "Precisão (m)",
    "Score facial",
    "Limite facial",
    "Vivacidade",
    "Alertas",
    "Registrado em (UTC)",
    "IP",
    "Hash",
  ];

  const data = filtered.map((r) => [
    formatDateShort(r.recordedAt, tz),
    formatClock(r.recordedAt, tz),
    r.employeeName,
    r.employeeEmail,
    PUNCH_LABELS[r.type],
    r.siteName ?? "",
    LOCATION_STATUS_LABELS[r.locationStatus],
    r.distanceMeters ?? "",
    r.accuracyMeters !== null ? Math.round(r.accuracyMeters) : "",
    r.faceScore.toFixed(4),
    r.faceThreshold.toFixed(2),
    r.livenessPassed ? "Sim" : "Não",
    (r.flags ?? []).map((f) => FLAG_LABELS[f] ?? f).join(", "),
    r.recordedAt.toISOString(),
    r.ipAddress ?? "",
    r.hash,
  ]);

  const csv = toCsv([header, ...data]);
  const fileName = `registros-ponto_${fromKey}_a_${toKey}.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
