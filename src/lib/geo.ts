import type { GeofencePolicy, LocationStatus } from "@/db/app-schema";

const EARTH_RADIUS_M = 6_371_008.8;

export type LatLng = { latitude: number; longitude: number };

export type GeofenceSite = LatLng & { id: string; radiusMeters: number };

export type LocationInput = LatLng & { accuracyMeters?: number | null };

export type GeofenceResult = {
  status: LocationStatus;
  /** Local mais próximo quando o registro é considerado dentro da área. */
  workSiteId: string | null;
  distanceMeters: number | null;
  allowed: boolean;
  flags: string[];
};

const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Distância em metros entre dois pontos (fórmula de Haversine). */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isValidLatLng(value: unknown): value is LatLng {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.latitude === "number" &&
    typeof v.longitude === "number" &&
    Number.isFinite(v.latitude) &&
    Number.isFinite(v.longitude) &&
    v.latitude >= -90 &&
    v.latitude <= 90 &&
    v.longitude >= -180 &&
    v.longitude <= 180
  );
}

/**
 * Política de geolocalização no registro de ponto.
 *
 * - Sem locais ativos cadastrados: a geocerca não é aplicada.
 * - `livre`: nunca bloqueia nem sinaliza (a localização ainda é gravada).
 * - `alerta`: registra e adiciona flags para o gestor revisar.
 * - `bloqueio`: recusa o registro fora da área ou sem localização confiável.
 *
 * A precisão informada pelo aparelho é usada como tolerância (limitada a 30 m
 * para não permitir que um GPS muito impreciso "acerte" o local) e acima de
 * `maxAccuracyMeters` a leitura é descartada por não ser confiável.
 */
export function evaluateLocation(params: {
  location: LocationInput | null;
  sites: GeofenceSite[];
  policy: GeofencePolicy;
  maxAccuracyMeters?: number;
}): GeofenceResult {
  const { policy, maxAccuracyMeters = 300 } = params;
  const sites = params.sites.filter((s) => isValidLatLng(s));

  if (sites.length === 0) {
    return { status: "sem_local_cadastrado", workSiteId: null, distanceMeters: null, allowed: true, flags: [] };
  }

  let location = params.location && isValidLatLng(params.location) ? params.location : null;
  const flags: string[] = [];

  if (location && typeof location.accuracyMeters === "number") {
    if (location.accuracyMeters > maxAccuracyMeters) {
      location = null;
      flags.push("precisao_baixa");
    }
  }

  const blockOnFailure = policy === "bloqueio";
  const reportFlags = policy !== "livre";

  if (!location) {
    if (blockOnFailure) {
      return { status: "sem_localizacao", workSiteId: null, distanceMeters: null, allowed: false, flags };
    }
    return {
      status: "sem_localizacao",
      workSiteId: null,
      distanceMeters: null,
      allowed: true,
      flags: reportFlags ? flags : [],
    };
  }

  let nearest: GeofenceSite | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const site of sites) {
    const d = haversineMeters(location, site);
    if (d < nearestDistance) {
      nearest = site;
      nearestDistance = d;
    }
  }

  if (!nearest) {
    return { status: "sem_local_cadastrado", workSiteId: null, distanceMeters: null, allowed: true, flags: [] };
  }

  const tolerance = Math.min(Math.max(location.accuracyMeters ?? 0, 0), 30);
  const inside = nearestDistance <= nearest.radiusMeters + tolerance;

  if (inside) {
    return {
      status: "dentro",
      workSiteId: nearest.id,
      distanceMeters: roundMeters(nearestDistance),
      allowed: true,
      flags: [],
    };
  }

  if (reportFlags && !blockOnFailure) flags.push("fora_da_area");

  return {
    status: "fora",
    workSiteId: null,
    distanceMeters: roundMeters(nearestDistance),
    allowed: !blockOnFailure,
    flags: reportFlags ? flags : [],
  };
}

function roundMeters(value: number): number {
  return Math.round(value * 10) / 10;
}
