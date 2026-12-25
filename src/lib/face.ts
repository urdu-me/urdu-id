import {
  FACE_DESCRIPTOR_LENGTH,
  FACE_ENROLLMENT_MAX_PAIRWISE_DISTANCE,
  FACE_GEOMETRY_ENROLLMENT_MAX_PAIRWISE_DISTANCE,
  FACE_GEOMETRY_LENGTH,
  FACE_GEOMETRY_MATCH_THRESHOLD,
  FACE_GEOMETRY_POINTS,
  FACE_MATCH_THRESHOLD,
} from "./constants";

export { FACE_DESCRIPTOR_LENGTH, FACE_GEOMETRY_LENGTH, FACE_GEOMETRY_POINTS };

/** Distância euclidiana entre dois descritores faciais (menor = mais parecido). */
export function euclideanDistance(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) {
    throw new Error("Descritores com tamanhos diferentes");
  }
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

/**
 * Valida o formato do descritor recebido do navegador.
 * Rejeita vetores vazios, com NaN/Infinity, dimensão errada ou valores absurdos.
 */
export function isValidDescriptor(value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length !== FACE_DESCRIPTOR_LENGTH) return false;
  let normSquared = 0;
  for (const v of value) {
    if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 20) return false;
    normSquared += v * v;
  }
  return normSquared > 0.1 && normSquared < 10_000;
}

export type LandmarkPoint = { x: number; y: number };

/**
 * Converte os 68 pontos do rosto num mapa geométrico normalizado (136 números).
 *
 * - origem no ponto médio entre os centros dos olhos;
 * - eixo X alinhado à linha dos olhos (remove inclinação da cabeça);
 * - escala = distância entre os centros dos olhos (remove distância da câmera).
 *
 * O resultado independe de resolução, posição e escala, e descreve as
 * proporções do rosto (sobrancelhas, olhos, nariz, boca, mandíbula).
 */
export function normalizeLandmarks(points: ReadonlyArray<LandmarkPoint>): number[] {
  if (points.length < FACE_GEOMETRY_POINTS) {
    throw new Error("São necessários 68 pontos faciais");
  }
  const centroid = (start: number, end: number) => {
    let x = 0;
    let y = 0;
    for (let i = start; i < end; i++) {
      x += points[i].x;
      y += points[i].y;
    }
    const n = end - start;
    return { x: x / n, y: y / n };
  };
  // Pontos 36–41: olho esquerdo (na imagem); 42–47: olho direito.
  const leftEye = centroid(36, 42);
  const rightEye = centroid(42, 48);
  const originX = (leftEye.x + rightEye.x) / 2;
  const originY = (leftEye.y + rightEye.y) / 2;
  const dx = rightEye.x - leftEye.x;
  const dy = rightEye.y - leftEye.y;
  const scale = Math.hypot(dx, dy);
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new Error("Pontos faciais inválidos");
  }
  const cos = dx / scale;
  const sin = dy / scale;
  const out: number[] = [];
  for (let i = 0; i < FACE_GEOMETRY_POINTS; i++) {
    const rx = (points[i].x - originX) / scale;
    const ry = (points[i].y - originY) / scale;
    // Rotação por -ângulo para deixar a linha dos olhos horizontal.
    out.push(Math.round((rx * cos + ry * sin) * 1e4) / 1e4);
    out.push(Math.round((-rx * sin + ry * cos) * 1e4) / 1e4);
  }
  return out;
}

/** Valida o formato do mapa geométrico normalizado (68 pontos × 2 coordenadas). */
export function isValidGeometry(value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length !== FACE_GEOMETRY_LENGTH) return false;
  let nonzero = false;
  for (const v of value) {
    if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 10) return false;
    if (v !== 0) nonzero = true;
  }
  return nonzero;
}

/** RMS da diferença coordenada a coordenada entre dois mapas geométricos. */
export function geometryDistance(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) {
    throw new Error("Mapas geométricos com tamanhos diferentes");
  }
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum / a.length);
}

export type FaceTemplateInput = {
  id: string;
  descriptor: readonly number[];
  /** Mapa geométrico normalizado (136 números). Opcional para modelos antigos. */
  geometry?: readonly number[] | null;
};

export type MatchOptions = {
  threshold?: number;
  geometry?: readonly number[] | null;
  geometryThreshold?: number;
};

export type TemplateMatch = {
  matched: boolean;
  /** Menor distância de aparência encontrada (quanto menor, mais parecido). */
  score: number;
  templateId: string | null;
  threshold: number;
  /** Distância geométrica do modelo avaliado (null quando não houve mapa para comparar). */
  geometryScore: number | null;
  geometryThreshold: number | null;
};

/**
 * Compara o mapa capturado ao vivo com os modelos cadastrados.
 *
 * O rosto só é aceito quando as DUAS provas passam:
 * 1. descritor de aparência (128 dimensões) abaixo do limite;
 * 2. mapa geométrico (68 pontos normalizados) abaixo do limite, quando ambos existem.
 *
 * Usa o melhor resultado entre até 3 modelos — o funcionário pode ter 3 capturas.
 */
export function matchFace(
  liveDescriptor: readonly number[],
  templates: ReadonlyArray<FaceTemplateInput>,
  optionsOrThreshold: number | MatchOptions = FACE_MATCH_THRESHOLD,
): TemplateMatch {
  const options: MatchOptions =
    typeof optionsOrThreshold === "number" ? { threshold: optionsOrThreshold } : optionsOrThreshold;
  const threshold = options.threshold ?? FACE_MATCH_THRESHOLD;
  const liveGeometry = options.geometry && isValidGeometry(options.geometry) ? options.geometry : null;
  const geometryThreshold = liveGeometry ? (options.geometryThreshold ?? FACE_GEOMETRY_MATCH_THRESHOLD) : null;

  type Candidate = { id: string; score: number; geometryScore: number | null; passes: boolean };
  const candidates: Candidate[] = [];

  for (const template of templates) {
    if (!isValidDescriptor(template.descriptor)) continue;
    const score = euclideanDistance(liveDescriptor, template.descriptor);
    let geometryScore: number | null = null;
    let geometryOk = true;
    if (liveGeometry && template.geometry != null) {
      if (isValidGeometry(template.geometry)) {
        geometryScore = geometryDistance(liveGeometry, template.geometry);
        geometryOk = geometryScore <= geometryThreshold!;
      }
      // Modelo sem mapa geométrico (legado) é comparado apenas pelo descritor.
    }
    candidates.push({ id: template.id, score, geometryScore, passes: score <= threshold && geometryOk });
  }

  if (candidates.length === 0) {
    return {
      matched: false,
      score: 1,
      templateId: null,
      threshold,
      geometryScore: null,
      geometryThreshold,
    };
  }

  const passing = candidates.filter((c) => c.passes);
  const pool = passing.length > 0 ? passing : candidates;
  const best = pool.reduce((a, b) => (b.score < a.score ? b : a));

  return {
    matched: passing.length > 0,
    score: Math.round(best.score * 10_000) / 10_000,
    templateId: best.id,
    threshold,
    geometryScore: best.geometryScore === null ? null : Math.round(best.geometryScore * 10_000) / 10_000,
    geometryThreshold,
  };
}

/**
 * Verifica se as capturas de cadastro são coerentes entre si (mesma pessoa),
 * tanto pelo descritor quanto pelo mapa geométrico.
 * Retorna a maior distância par a par encontrada.
 */
export function maxPairwiseDistance(descriptors: ReadonlyArray<readonly number[]>): number {
  let max = 0;
  for (let i = 0; i < descriptors.length; i++) {
    for (let j = i + 1; j < descriptors.length; j++) {
      max = Math.max(max, euclideanDistance(descriptors[i], descriptors[j]));
    }
  }
  return max;
}

export function maxPairwiseGeometryDistance(geometries: ReadonlyArray<readonly number[]>): number {
  let max = 0;
  for (let i = 0; i < geometries.length; i++) {
    for (let j = i + 1; j < geometries.length; j++) {
      max = Math.max(max, geometryDistance(geometries[i], geometries[j]));
    }
  }
  return max;
}

export function areEnrollmentSamplesConsistent(
  descriptors: ReadonlyArray<readonly number[]>,
  maxDistance: number = FACE_ENROLLMENT_MAX_PAIRWISE_DISTANCE,
  geometries?: ReadonlyArray<readonly number[] | null | undefined>,
  geometryMaxDistance: number = FACE_GEOMETRY_ENROLLMENT_MAX_PAIRWISE_DISTANCE,
): boolean {
  if (descriptors.length < 2) return true;
  if (maxPairwiseDistance(descriptors) > maxDistance) return false;

  if (geometries) {
    if (geometries.length !== descriptors.length) return false;
    const valid = geometries.filter((g): g is readonly number[] => g != null);
    if (valid.length !== geometries.length) return false;
    if (!valid.every((g) => isValidGeometry(g))) return false;
    if (maxPairwiseGeometryDistance(valid) > geometryMaxDistance) return false;
  }
  return true;
}
