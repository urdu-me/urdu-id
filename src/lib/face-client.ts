/**
 * Utilitários de reconhecimento facial executados somente no navegador.
 * Todo o processamento pesado (detecção, 68 pontos e descritor) roda no
 * aparelho do funcionário; o servidor recebe apenas números (mapa vetorial).
 */
import type * as FaceApiNamespace from "@vladmandic/face-api";

export type FaceApi = typeof FaceApiNamespace;

let loadingPromise: Promise<FaceApi> | null = null;

/** Carrega o TFJS + modelos locais (de /models) uma única vez por sessão. */
export function loadFaceApi(): Promise<FaceApi> {
  if (!loadingPromise) {
    loadingPromise = (async () => {
      const faceapi = (await import("@vladmandic/face-api")) as unknown as FaceApi;
      const base = "/models";
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(base),
        faceapi.nets.faceLandmark68Net.loadFromUri(base),
        faceapi.nets.faceRecognitionNet.loadFromUri(base),
      ]);
      return faceapi;
    })().catch((error) => {
      loadingPromise = null;
      throw error;
    });
  }
  return loadingPromise;
}

/** 320 px dá pontos faciais mais estáveis que 224 px (mais precisão no mapa geométrico). */
export const DETECTOR_INPUT_SIZE = 320;

export function makeDetectorOptions(faceapi: FaceApi) {
  return new faceapi.TinyFaceDetectorOptions({
    inputSize: DETECTOR_INPUT_SIZE,
    scoreThreshold: 0.5,
  });
}

/** Detecta um único rosto (sem landmarks). Devolve `undefined` em erro de inferência. */
export async function detectOneFace(faceapi: FaceApi, input: HTMLVideoElement) {
  try {
    return await faceapi.detectSingleFace(input, makeDetectorOptions(faceapi));
  } catch {
    return undefined;
  }
}

/** Detecta um rosto com os 68 pontos de referência (usado na prova de vivacidade). */
export async function detectFaceWithLandmarks(faceapi: FaceApi, input: HTMLVideoElement) {
  try {
    return await faceapi.detectSingleFace(input, makeDetectorOptions(faceapi)).withFaceLandmarks();
  } catch {
    return undefined;
  }
}

/** Detecta rosto + 68 pontos + descritor de aparência (128 números). */
export async function detectFaceWithDescriptor(faceapi: FaceApi, input: HTMLVideoElement) {
  try {
    return await faceapi
      .detectSingleFace(input, makeDetectorOptions(faceapi))
      .withFaceLandmarks()
      .withFaceDescriptor();
  } catch {
    return undefined;
  }
}

/* ------------------------------- Enquadramento ------------------------------ */

export type Alignment = "ok" | "no-face" | "too-far" | "too-close" | "left" | "right" | "up" | "down";

export const ALIGNMENT_MESSAGES: Record<Alignment, string> = {
  ok: "Enquadramento perfeito",
  "no-face": "Posicione o rosto dentro da moldura",
  "too-far": "Aproxime o rosto da câmera",
  "too-close": "Afaste um pouco o rosto da câmera",
  left: "Mova o rosto um pouco para a direita",
  right: "Mova o rosto um pouco para a esquerda",
  up: "Abaixe um pouco o rosto",
  down: "Levante um pouco o rosto",
};

/**
 * Confere se o rosto detectado está bem enquadrado no vídeo.
 * Usa proporções relativas, então funciona em qualquer resolução de câmera.
 */
export function checkAlignment(
  box: { x: number; y: number; width: number; height: number },
  videoWidth: number,
  videoHeight: number,
): Alignment {
  if (videoWidth === 0 || videoHeight === 0 || box.width === 0) return "no-face";

  const widthRatio = box.width / videoWidth;
  if (widthRatio < 0.24) return "too-far";
  if (widthRatio > 0.82) return "too-close";

  const centerX = (box.x + box.width / 2) / videoWidth;
  const centerY = (box.y + box.height / 2) / videoHeight;

  if (centerX < 0.34) return "left";
  if (centerX > 0.66) return "right";
  if (centerY < 0.28) return "up";
  if (centerY > 0.68) return "down";

  return "ok";
}

/* ----------------------------- Vivacidade (blink) ---------------------------- */

type Point = { x: number; y: number };

/** Eye Aspect Ratio (Soukupová & Čech): cai perto de zero quando o olho fecha. */
export function eyeAspectRatio(points: ReadonlyArray<Point>): number {
  if (points.length < 6) return 0;
  const [p1, p2, p3, p4, p5, p6] = points;
  const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const horizontal = dist(p1, p4);
  if (horizontal === 0) return 0;
  return (dist(p2, p6) + dist(p3, p5)) / (2 * horizontal);
}

export function averageEyeAspectRatio(landmarks: {
  getLeftEye: () => Point[];
  getRightEye: () => Point[];
}): number {
  const left = eyeAspectRatio(landmarks.getLeftEye());
  const right = eyeAspectRatio(landmarks.getRightEye());
  return (left + right) / 2;
}

export type BlinkStatus = "idle" | "open" | "closed" | "blink";

/**
 * Detector de piscada adaptativo: aprende a abertura natural dos olhos do
 * usuário (baseline) e exige a sequência olho aberto → fechado → aberto.
 * Assim funciona bem com olhos naturalmente mais fechados ou maquiagem.
 */
export function createBlinkDetector() {
  let baseline = 0;
  let state: "wait-open" | "wait-close" | "done" = "wait-open";
  let openFrames = 0;
  let closedSeen = false;

  function reset() {
    state = "wait-open";
    openFrames = 0;
    closedSeen = false;
  }

  function push(ear: number): BlinkStatus {
    if (!Number.isFinite(ear) || ear <= 0) return "idle";

    // O baseline só sobe (olhos bem abertos) e decai bem devagar.
    baseline = Math.max(baseline * 0.997, ear);
    const base = Math.max(baseline, 0.24);

    if (state === "done") return "blink";

    if (state === "wait-open") {
      if (ear >= base * 0.82) {
        openFrames += 1;
        if (openFrames >= 2) {
          state = "wait-close";
          return "open";
        }
      } else {
        openFrames = 0;
      }
      return "idle";
    }

    // state === "wait-close" — aguarda o olho fechar de verdade
    if (ear <= base * 0.72) {
      closedSeen = true;
      return "closed";
    }

    if (closedSeen && ear >= base * 0.82) {
      state = "done";
      return "blink";
    }

    return closedSeen ? "closed" : "open";
  }

  return {
    push,
    reset,
    get baseline() {
      return baseline;
    },
    get done() {
      return state === "done";
    },
  };
}

/* --------------------------------- Câmera --------------------------------- */

export function stopMediaStream(stream: MediaStream | null | undefined) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // ignora
    }
  }
}

export function cameraErrorMessage(error: unknown): string {
  const name = (error as { name?: string } | null)?.name ?? "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "O acesso à câmera foi bloqueado. Permita a câmera nas configurações do navegador e tente novamente.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "Nenhuma câmera compatível foi encontrada neste aparelho.";
    case "NotReadableError":
      return "A câmera está sendo usada por outro aplicativo. Feche-o e tente novamente.";
    default:
      return "Não foi possível abrir a câmera. Verifique as permissões do navegador e tente novamente.";
  }
}

/** Converte o descriptor (Float32Array) em um array simples para enviar via JSON. */
export function descriptorToArray(descriptor: Float32Array | number[]): number[] {
  return Array.from(descriptor as ArrayLike<number>, (v: number) => Math.round(v * 1e6) / 1e6);
}
