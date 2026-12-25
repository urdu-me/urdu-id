import { describe, expect, it } from "vitest";
import {
  areEnrollmentSamplesConsistent,
  euclideanDistance,
  geometryDistance,
  isValidDescriptor,
  isValidGeometry,
  matchFace,
  maxPairwiseDistance,
  normalizeLandmarks,
} from "@/lib/face";
import {
  FACE_ENROLLMENT_MAX_PAIRWISE_DISTANCE,
  FACE_GEOMETRY_LENGTH,
  FACE_GEOMETRY_MATCH_THRESHOLD,
  FACE_MATCH_THRESHOLD,
} from "@/lib/constants";

/** Vetor de 128 dimensões com norma ~1 e deslocamento controlado. */
function descriptor(seed = 0, delta = 0): number[] {
  const base = Array.from({ length: 128 }, (_, i) => Math.sin(i + seed) * 0.08 + (i === 0 ? 0.5 : 0));
  if (delta !== 0) base[1] += delta;
  return base;
}

describe("euclideanDistance", () => {
  it("é 0 para vetores iguais e positiva para diferentes", () => {
    const a = descriptor(1);
    expect(euclideanDistance(a, a)).toBe(0);
    expect(euclideanDistance(a, descriptor(2))).toBeGreaterThan(0);
  });

  it("rejeita vetores de tamanhos diferentes", () => {
    expect(() => euclideanDistance([1, 2], [1, 2, 3])).toThrow();
  });
});

describe("isValidDescriptor", () => {
  it("aceita um vetor válido de 128 números", () => {
    expect(isValidDescriptor(descriptor())).toBe(true);
  });

  it("rejeita dimensão errada, vetor nulo, NaN, Infinity e valores absurdos", () => {
    expect(isValidDescriptor([])).toBe(false);
    expect(isValidDescriptor([1, 2, 3])).toBe(false);
    expect(isValidDescriptor(new Array(128).fill(0))).toBe(false);
    const withNaN = descriptor();
    withNaN[10] = Number.NaN;
    expect(isValidDescriptor(withNaN)).toBe(false);
    const withInf = descriptor();
    withInf[10] = Number.POSITIVE_INFINITY;
    expect(isValidDescriptor(withInf)).toBe(false);
    const huge = descriptor();
    huge[10] = 21;
    expect(isValidDescriptor(huge)).toBe(false);
    expect(isValidDescriptor("nao é vetor")).toBe(false);
    expect(isValidDescriptor(null)).toBe(false);
  });
});

describe("matchFace", () => {
  const enrolled = descriptor(1);

  it("reconhece quando a distância fica abaixo do limite", () => {
    const live = descriptor(1, 0.05);
    const result = matchFace(live, [{ id: "t1", descriptor: enrolled }]);
    expect(result.matched).toBe(true);
    expect(result.templateId).toBe("t1");
    expect(result.threshold).toBe(FACE_MATCH_THRESHOLD);
    expect(result.score).toBeLessThan(FACE_MATCH_THRESHOLD);
  });

  it("recusa outra pessoa (distância acima do limite)", () => {
    const other = descriptor(30, 0.4);
    const result = matchFace(other, [{ id: "t1", descriptor: enrolled }]);
    expect(result.matched).toBe(false);
    expect(result.score).toBeGreaterThan(FACE_MATCH_THRESHOLD);
  });

  it("usa a menor distância entre até 3 modelos cadastrados", () => {
    const live = descriptor(5, 0.02);
    const result = matchFace(live, [
      { id: "ruim", descriptor: descriptor(40, 0.5) },
      { id: "bom", descriptor: live },
      { id: "medio", descriptor: descriptor(1, 0.2) },
    ]);
    expect(result.matched).toBe(true);
    expect(result.templateId).toBe("bom");
    expect(result.score).toBe(0);
  });

  it("ignora modelos com descritor inválido", () => {
    const result = matchFace(descriptor(1), [{ id: "corrompido", descriptor: [1, 2] }]);
    expect(result.matched).toBe(false);
    expect(result.templateId).toBeNull();
  });
});

describe("mapa geométrico normalizado (68 pontos)", () => {
  /** 68 pontos sintéticos: olho esquerdo em (100,100), direito em (200,100) e o resto ao redor. */
  function landmarks(transform: (x: number, y: number) => [number, number] = (x, y) => [x, y]) {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < 68; i++) {
      let x: number;
      let y: number;
      if (i < 36) {
        // mandíbula, sobrancelhas e nariz
        const a = (i / 36) * Math.PI;
        x = 150 - Math.cos(a) * 70;
        y = 90 + Math.sin(a) * 95;
      } else if (i < 42) {
        // olho esquerdo: 6 pontos em volta de (100, 100)
        const a = ((i - 36) / 6) * Math.PI * 2;
        x = 100 + Math.cos(a) * 8;
        y = 100 + Math.sin(a) * 3;
      } else if (i < 48) {
        // olho direito: 6 pontos em volta de (200, 100)
        const a = ((i - 42) / 6) * Math.PI * 2;
        x = 200 + Math.cos(a) * 8;
        y = 100 + Math.sin(a) * 3;
      } else {
        // boca
        const a = ((i - 48) / 20) * Math.PI * 2;
        x = 150 + Math.cos(a) * 30;
        y = 170 + Math.sin(a) * 10;
      }
      const [tx, ty] = transform(x, y);
      pts.push({ x: tx, y: ty });
    }
    return pts;
  }

  /** Mapa geométrico do mesmo padrão sintético; `drift` altera queixo e nariz em relação aos olhos. */
  function geometry(drift = 0): number[] {
    const pts = landmarks();
    if (drift !== 0) {
      for (const i of [8, 30, 33]) {
        pts[i] = { x: pts[i].x + drift * 50, y: pts[i].y + drift * 30 };
      }
    }
    return normalizeLandmarks(pts);
  }

  it("gera 136 números com os olhos em (-0.5, 0) e (0.5, 0)", () => {
    const map = normalizeLandmarks(landmarks());
    expect(map).toHaveLength(FACE_GEOMETRY_LENGTH);
    expect(isValidGeometry(map)).toBe(true);
    // média dos pontos 36–41 (olho esquerdo) e 42–47 (olho direito)
    const eyeCenter = (start: number) => {
      let x = 0;
      let y = 0;
      for (let i = start; i < start + 6; i++) {
        x += map[i * 2];
        y += map[i * 2 + 1];
      }
      return { x: x / 6, y: y / 6 };
    };
    expect(eyeCenter(36).x).toBeCloseTo(-0.5, 2);
    expect(eyeCenter(36).y).toBeCloseTo(0, 2);
    expect(eyeCenter(42).x).toBeCloseTo(0.5, 2);
    expect(eyeCenter(42).y).toBeCloseTo(0, 2);
  });

  it("é invariante a translação, escala e rotação", () => {
    const base = normalizeLandmarks(landmarks());
    const moved = normalizeLandmarks(landmarks((x, y) => [x + 120, y - 45]));
    const scaled = normalizeLandmarks(landmarks((x, y) => [x * 2.4, y * 2.4]));
    const angle = (23 * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rotated = normalizeLandmarks(landmarks((x, y) => [x * cos - y * sin, x * sin + y * cos]));
    expect(geometryDistance(base, moved)).toBeLessThan(0.001);
    expect(geometryDistance(base, scaled)).toBeLessThan(0.001);
    expect(geometryDistance(base, rotated)).toBeLessThan(0.002);
  });

  it("valida formato do mapa geométrico", () => {
    const good = geometry();
    expect(isValidGeometry(good)).toBe(true);
    expect(isValidGeometry([])).toBe(false);
    expect(isValidGeometry(new Array(100).fill(0.1))).toBe(false);
    expect(isValidGeometry(new Array(FACE_GEOMETRY_LENGTH).fill(0))).toBe(false);
    const withNaN = geometry();
    withNaN[5] = Number.NaN;
    expect(isValidGeometry(withNaN)).toBe(false);
    const huge = geometry();
    huge[5] = 50;
    expect(isValidGeometry(huge)).toBe(false);
    expect(isValidGeometry("nao é vetor")).toBe(false);
  });

  it("rejeita menos de 68 pontos", () => {
    expect(() => normalizeLandmarks(landmarks().slice(0, 60))).toThrow();
  });

  it("calcula a distância geométrica RMS (0 para iguais)", () => {
    const a = geometry();
    const b = geometry(0.2);
    expect(geometryDistance(a, a)).toBe(0);
    expect(geometryDistance(a, b)).toBeGreaterThan(0);
    expect(() => geometryDistance(a, a.slice(0, 100))).toThrow();
  });
});

describe("consistência do cadastro", () => {
  it("calcula a maior distância par a par", () => {
    const a = descriptor(1);
    const b = descriptor(1, 0.1);
    const c = descriptor(1, 0.3);
    expect(maxPairwiseDistance([a, b, c])).toBeCloseTo(0.3, 5);
  });

  it("aceita capturas da mesma pessoa e recusa capturas muito diferentes", () => {
    const same = [descriptor(1), descriptor(1, 0.05), descriptor(1, 0.1)];
    expect(areEnrollmentSamplesConsistent(same)).toBe(true);

    const mixed = [descriptor(1), descriptor(1, 0.1), descriptor(30, 0.5)];
    expect(maxPairwiseDistance(mixed)).toBeGreaterThan(FACE_ENROLLMENT_MAX_PAIRWISE_DISTANCE);
    expect(areEnrollmentSamplesConsistent(mixed)).toBe(false);
  });

  it("é verdadeiro para menos de duas capturas", () => {
    expect(areEnrollmentSamplesConsistent([])).toBe(true);
    expect(areEnrollmentSamplesConsistent([descriptor(1)])).toBe(true);
  });

  it("confere também o mapa geométrico das capturas", () => {
    const geo = Array.from({ length: FACE_GEOMETRY_LENGTH }, (_, i) => (i === 0 ? 0.5 : (i % 7) * 0.01));
    const geoDrift = geo.map((v, i) => (i === 1 ? v + 0.01 : v));
    const geoFar = geo.map((v, i) => (i % 2 === 0 ? v + 0.5 : v - 0.5));

    expect(areEnrollmentSamplesConsistent([descriptor(1), descriptor(1, 0.05)], undefined, [geo, geoDrift])).toBe(true);
    expect(areEnrollmentSamplesConsistent([descriptor(1), descriptor(1, 0.05)], undefined, [geo, geoFar])).toBe(false);
    expect(areEnrollmentSamplesConsistent([descriptor(1), descriptor(1, 0.05)], undefined, [geo])).toBe(false);
    expect(areEnrollmentSamplesConsistent([descriptor(1), descriptor(1, 0.05)], undefined, [geo, [1, 2, 3]])).toBe(false);
  });
});

describe("matchFace com mapa geométrico", () => {
  const geo = () => Array.from({ length: FACE_GEOMETRY_LENGTH }, (_, i) => (i === 0 ? 0.5 : (i % 11) * 0.02));
  const geoFar = () => geo().map((v, i) => (i === 0 ? v : v + 0.4));

  it("aceita quando descritor e geometria conferem", () => {
    const result = matchFace(
      descriptor(1, 0.02),
      [{ id: "t1", descriptor: descriptor(1), geometry: geo() }],
      { geometry: geo().map((v, i) => (i === 0 ? v : v + 0.002)) },
    );
    expect(result.matched).toBe(true);
    expect(result.templateId).toBe("t1");
    expect(result.geometryScore).not.toBeNull();
    expect(result.geometryScore!).toBeLessThan(FACE_GEOMETRY_MATCH_THRESHOLD);
    expect(result.geometryThreshold).toBe(FACE_GEOMETRY_MATCH_THRESHOLD);
  });

  it("recusa mesmo com descritor parecido quando a geometria não confere", () => {
    const result = matchFace(
      descriptor(1, 0.02),
      [{ id: "t1", descriptor: descriptor(1), geometry: geo() }],
      { geometry: geoFar() },
    );
    expect(result.matched).toBe(false);
    expect(result.geometryScore!).toBeGreaterThan(FACE_GEOMETRY_MATCH_THRESHOLD);
    expect(result.score).toBeLessThan(FACE_MATCH_THRESHOLD);
  });

  it("mantém compatibilidade com modelos antigos sem geometria", () => {
    const result = matchFace(descriptor(1, 0.02), [{ id: "t1", descriptor: descriptor(1) }], { geometry: geo() });
    expect(result.matched).toBe(true);
    expect(result.geometryScore).toBeNull();
  });

  it("escolhe entre os modelos o que passa nas duas provas", () => {
    const result = matchFace(
      descriptor(1, 0.01),
      [
        { id: "geometria-ruim", descriptor: descriptor(1, 0.005), geometry: geoFar() },
        { id: "completo", descriptor: descriptor(1, 0.05), geometry: geo() },
      ],
      { geometry: geo() },
    );
    expect(result.matched).toBe(true);
    expect(result.templateId).toBe("completo");
  });
});
