"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  CircleAlert,
  Clock3,
  Loader2,
  MapPin,
  RefreshCw,
  ScanFace,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { LocationStatus, PunchType } from "@/db/app-schema";
import {
  FLAG_LABELS,
  LOCATION_STATUS_LABELS,
  PUNCH_LABELS,
  PUNCH_TYPES,
} from "@/lib/constants";
import { normalizeLandmarks } from "@/lib/face";
import {
  ALIGNMENT_MESSAGES,
  averageEyeAspectRatio,
  cameraErrorMessage,
  checkAlignment,
  createBlinkDetector,
  descriptorToArray,
  detectFaceWithDescriptor,
  detectFaceWithLandmarks,
  loadFaceApi,
  stopMediaStream,
  type FaceApi,
} from "@/lib/face-client";
import { cn } from "@/lib/utils";

type Phase = "idle" | "model" | "camera" | "align" | "blink" | "capture" | "submitting" | "success" | "error";
type LocationData = { latitude: number; longitude: number; accuracyMeters?: number };
type LocationPhase = "idle" | "locating" | "ok" | "failed";

type SuccessRecord = {
  id: string;
  type: PunchType;
  recordedAt: string;
  locationStatus: LocationStatus;
  distanceMeters: number | null;
  flags: string[];
  faceScore: number;
};

const ACTIVE_PHASES: Phase[] = ["model", "camera", "align", "blink", "capture", "submitting"];

function formatTimeInZone(iso: string, timeZone: string, withSeconds = false): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    ...(withSeconds ? { second: "2-digit" as const } : {}),
  }).format(new Date(iso));
}

function waitForVideo(video: HTMLVideoElement, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const started = Date.now();
    const check = () => {
      if (video.readyState >= 2 && video.videoWidth > 0) return resolve();
      if (Date.now() - started >= timeoutMs) return resolve();
      window.setTimeout(check, 60);
    };
    check();
  });
}

export function PunchPanel({
  nextType: initialNextType,
  timezone,
}: {
  nextType: PunchType;
  timezone: string;
}) {
  const router = useRouter();

  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [result, setResult] = useState<SuccessRecord | null>(null);
  const [nextType, setNextType] = useState<PunchType>(initialNextType);
  const [selectedType, setSelectedType] = useState<PunchType>(initialNextType);
  const [locationPhase, setLocationPhase] = useState<LocationPhase>("idle");
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);

  const phaseRef = useRef<Phase>("idle");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const runIdRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const faceapiRef = useRef<FaceApi | null>(null);
  const locationRef = useRef<LocationData | null>(null);
  const locationPromiseRef = useRef<Promise<LocationData | null> | null>(null);
  const challengeRef = useRef<string | null>(null);
  const typeRef = useRef<PunchType>(initialNextType);
  const manualPickRef = useRef(false);
  const livenessFramesRef = useRef(0);
  const alignedFramesRef = useRef(0);
  const blinkStartRef = useRef(0);

  // Sincroniza a sugestão do servidor (após router.refresh) quando o usuário não escolheu manualmente.
  useEffect(() => {
    setNextType(initialNextType);
    if (!manualPickRef.current) {
      typeRef.current = initialNextType;
      setSelectedType(initialNextType);
    }
  }, [initialNextType]);

  // Limpa câmera e timers ao sair da tela.
  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      if (timerRef.current) clearTimeout(timerRef.current);
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  /* ------------------------------- helpers ------------------------------- */

  function changePhase(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function releaseCamera() {
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    const video = videoRef.current;
    if (video) {
      video.srcObject = null;
    }
  }

  function schedule(runId: number, fn: () => void, delay: number) {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (runIdRef.current === runId) fn();
    }, delay);
  }

  function startLocation() {
    locationRef.current = null;
    locationPromiseRef.current = null;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLocationPhase("failed");
      return;
    }
    setLocationPhase("locating");
    setLocationAccuracy(null);
    locationPromiseRef.current = new Promise<LocationData | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const data: LocationData = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracyMeters: Number.isFinite(position.coords.accuracy)
              ? Math.round(position.coords.accuracy)
              : undefined,
          };
          locationRef.current = data;
          setLocationPhase("ok");
          setLocationAccuracy(data.accuracyMeters ?? null);
          resolve(data);
        },
        () => {
          setLocationPhase("failed");
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: 20_000 },
      );
    });
  }

  async function locationForSubmit(): Promise<LocationData | null> {
    if (locationRef.current) return locationRef.current;
    const pending = locationPromiseRef.current;
    if (!pending) return null;
    const timeout = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), 6_000);
    });
    return Promise.race([pending, timeout]);
  }

  /* --------------------------------- fluxo -------------------------------- */

  async function start() {
    if (ACTIVE_PHASES.includes(phaseRef.current)) return;

    const runId = ++runIdRef.current;
    if (timerRef.current) clearTimeout(timerRef.current);

    setError(null);
    setResult(null);
    changePhase("model");
    setMessage("Carregando mapa facial…");
    startLocation();

    try {
      const faceapi = faceapiRef.current ?? (await loadFaceApi());
      faceapiRef.current = faceapi;
      if (runIdRef.current !== runId) return;

      changePhase("camera");
      setMessage("Abrindo a câmera…");

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw Object.assign(new Error("getUserMedia indisponível"), { name: "NotSupportedError" });
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      });

      if (runIdRef.current !== runId) {
        stopMediaStream(stream);
        return;
      }
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) {
        releaseCamera();
        return;
      }
      video.srcObject = stream;
      video.muted = true;
      try {
        await video.play();
      } catch {
        // alguns navegadores só reproduzem após o primeiro frame; seguimos
      }
      await waitForVideo(video, 5_000);
      if (runIdRef.current !== runId) return;

      setMessage("Preparando verificação segura…");
      const challengeRes = await fetch("/api/ponto/desafio", { method: "POST" });
      const challengeData = (await challengeRes.json().catch(() => ({}))) as {
        challenge?: string;
        error?: string;
        code?: string;
      };
      if (runIdRef.current !== runId) return;
      if (!challengeRes.ok || !challengeData.challenge) {
        releaseCamera();
        setError({
          message: challengeData.error ?? "Não foi possível iniciar a verificação. Tente novamente.",
          code: challengeData.code,
        });
        changePhase("error");
        return;
      }

      challengeRef.current = challengeData.challenge;
      alignedFramesRef.current = 0;
      livenessFramesRef.current = 0;
      changePhase("align");
      setMessage(ALIGNMENT_MESSAGES["no-face"]);

      void loop(runId, faceapi, createBlinkDetector());
    } catch (err) {
      if (runIdRef.current !== runId) return;
      releaseCamera();
      const name = (err as { name?: string } | null)?.name;
      setError({
        message:
          name === "NotSupportedError"
            ? "Este navegador não permite usar a câmera. Abra o sistema em um navegador atualizado (Chrome, Safari ou Edge)."
            : cameraErrorMessage(err),
      });
      changePhase("error");
    }
  }

  async function loop(runId: number, faceapi: FaceApi, blink: ReturnType<typeof createBlinkDetector>) {
    const video = videoRef.current;
    if (!video || runIdRef.current !== runId) return;
    if (video.readyState < 2 || video.videoWidth === 0) {
      schedule(runId, () => void loop(runId, faceapi, blink), 120);
      return;
    }

    const result = await detectFaceWithLandmarks(faceapi, video);
    if (runIdRef.current !== runId) return;

    if (!result) {
      blink.reset();
      alignedFramesRef.current = 0;
      if (phaseRef.current === "blink" || phaseRef.current === "capture") changePhase("align");
      setMessage(ALIGNMENT_MESSAGES["no-face"]);
      schedule(runId, () => void loop(runId, faceapi, blink), 130);
      return;
    }

    const alignment = checkAlignment(result.detection.box, video.videoWidth, video.videoHeight);
    if (alignment !== "ok") {
      blink.reset();
      alignedFramesRef.current = 0;
      if (phaseRef.current === "blink" || phaseRef.current === "capture") changePhase("align");
      setMessage(ALIGNMENT_MESSAGES[alignment]);
      schedule(runId, () => void loop(runId, faceapi, blink), 130);
      return;
    }

    if (phaseRef.current === "align") {
      alignedFramesRef.current += 1;
      if (alignedFramesRef.current >= 2) {
        changePhase("blink");
        blink.reset();
        livenessFramesRef.current = 0;
        blinkStartRef.current = Date.now();
        setMessage("Olhe para a câmera e pisque uma vez, devagar");
      } else {
        setMessage("Enquadramento perfeito…");
      }
      schedule(runId, () => void loop(runId, faceapi, blink), 110);
      return;
    }

    if (phaseRef.current === "blink") {
      // Segurança: se o usuário não conseguir piscar em 20s, recomeça a contagem.
      if (Date.now() - blinkStartRef.current > 20_000) {
        blink.reset();
        blinkStartRef.current = Date.now();
        setMessage("Pisque de forma mais marcada, como se estivesse com sono");
      }

      const ear = averageEyeAspectRatio(result.landmarks);
      livenessFramesRef.current += 1;
      const status = blink.push(ear);

      if (status === "idle") setMessage("Olhe para a câmera e pisque uma vez, devagar");
      else if (status === "open") setMessage("Agora pisque devagar");
      else if (status === "closed") setMessage("Muito bem… abra os olhos");

      if (status !== "blink") {
        schedule(runId, () => void loop(runId, faceapi, blink), 100);
        return;
      }

      // Piscada confirmada: captura o descritor facial em um frame enquadrado.
      changePhase("capture");
      setMessage("Confirmando identidade…");

      const full = await detectFaceWithDescriptor(faceapi, video);
      if (runIdRef.current !== runId) return;

      if (!full || !full.descriptor) {
        changePhase("blink");
        blink.reset();
        blinkStartRef.current = Date.now();
        setMessage("Quase lá! Pisque novamente");
        schedule(runId, () => void loop(runId, faceapi, blink), 120);
        return;
      }

      const alignment2 = checkAlignment(full.detection.box, video.videoWidth, video.videoHeight);
      if (alignment2 !== "ok") {
        changePhase("align");
        alignedFramesRef.current = 0;
        blink.reset();
        setMessage(ALIGNMENT_MESSAGES[alignment2]);
        schedule(runId, () => void loop(runId, faceapi, blink), 120);
        return;
      }

      if (timerRef.current) clearTimeout(timerRef.current);
      releaseCamera();
      await submitDescriptor(runId, full.descriptor, full.landmarks.positions);
      return;
    }

    schedule(runId, () => void loop(runId, faceapi, blink), 150);
  }

  async function submitDescriptor(runId: number, descriptor: Float32Array, landmarks: ReadonlyArray<{ x: number; y: number }>) {
    changePhase("submitting");
    setMessage("Registrando seu ponto…");

    const challenge = challengeRef.current;
    if (!challenge) {
      setError({ message: "Sessão de verificação expirada. Tente novamente." });
      changePhase("error");
      return;
    }

    const location = await locationForSubmit();
    if (runIdRef.current !== runId) return;

    let geometry: number[] | undefined;
    try {
      geometry = normalizeLandmarks(landmarks);
    } catch {
      geometry = undefined;
    }

    try {
      const res = await fetch("/api/ponto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challenge,
          descriptor: descriptorToArray(descriptor),
          geometry,
          liveness: { method: "blink", passed: true, frames: livenessFramesRef.current },
          type: typeRef.current,
          location: location ?? undefined,
          clientTime: new Date().toISOString(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        record?: SuccessRecord;
        nextType?: PunchType;
        error?: string;
        code?: string;
      };

      if (!res.ok || !data.record) {
        setError({
          message: data.error ?? "Não foi possível registrar o ponto. Tente novamente.",
          code: data.code,
        });
        changePhase("error");
        return;
      }

      challengeRef.current = null;
      manualPickRef.current = false;
      setResult(data.record);
      if (data.nextType) setNextType(data.nextType);
      changePhase("success");
      router.refresh();
    } catch {
      setError({ message: "Não foi possível conectar ao servidor. Verifique sua internet e tente novamente." });
      changePhase("error");
    }
  }

  function pickType(type: PunchType) {
    manualPickRef.current = true;
    typeRef.current = type;
    setSelectedType(type);
  }

  function backToIdle() {
    setError(null);
    setResult(null);
    changePhase("idle");
    setMessage("");
    // A próxima tentativa usa a sugestão mais recente do servidor.
    setSelectedType(nextType);
    typeRef.current = nextType;
    manualPickRef.current = false;
  }

  /* ---------------------------------- UI ---------------------------------- */

  const isActive = ACTIVE_PHASES.includes(phase);
  const showVideo = isActive;
  const isBusy = phase === "model" || phase === "camera" || phase === "capture" || phase === "submitting";

  const locationText =
    locationPhase === "ok"
      ? locationAccuracy
        ? `Precisão de ±${locationAccuracy} m`
        : "Localização obtida"
      : locationPhase === "locating"
        ? "Obtendo sua posição…"
        : locationPhase === "failed"
          ? "Sem acesso à localização"
          : "Solicitada ao iniciar";

  const step = phase === "align" || phase === "model" || phase === "camera" ? 1 : phase === "blink" ? 2 : phase === "capture" || phase === "submitting" ? 3 : 0;

  return (
    <div className="space-y-5">
      {/* Seletor de tipo */}
      <div>
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 border-b border-slate-200 pb-2">
          <p className="eyebrow text-slate-500">Tipo de marcação</p>
          <span className="text-xs text-slate-500">
            Sugestão do sistema:{" "}
            <strong className="font-semibold text-slate-800">{PUNCH_LABELS[nextType]}</strong>
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Tipo de marcação">
          {PUNCH_TYPES.map((type) => {
            const active = selectedType === type;
            return (
              <button
                key={type}
                type="button"
                disabled={isActive}
                aria-pressed={active}
                onClick={() => pickType(type)}
                className={cn(
                  "flex h-10 items-center justify-center rounded-md border px-2 text-center text-[12px] leading-tight font-semibold transition disabled:cursor-not-allowed disabled:opacity-55",
                  active
                    ? "border-slate-900 bg-brand-400 text-slate-950 shadow-[2px_2px_0_#141612]"
                    : "border-slate-300 bg-white text-slate-600 hover:border-slate-900 hover:text-slate-950",
                )}
              >
                {PUNCH_LABELS[type]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Área principal: câmera / sucesso / erro / instrução */}
      <div className="relative mx-auto w-full max-w-[360px]">
        {phase === "success" && result ? (
          <div className="animate-pop overflow-hidden rounded-xl border border-slate-300 border-t-[3px] border-t-brand-500 bg-white text-center shadow-[5px_5px_0_rgba(20,22,18,0.08)]">
            <div className="p-5 sm:p-6">
              <div className="mx-auto flex size-14 -rotate-3 items-center justify-center rounded-lg bg-brand-400 text-slate-950 shadow-[3px_3px_0_#141612]">
                <Check className="size-7" strokeWidth={3} />
              </div>
              <p className="eyebrow mt-5 text-brand-700">Comprovante de marcação</p>
              <h3 className="mt-1.5 font-display text-[1.75rem] leading-none font-semibold tracking-[-0.015em] text-slate-950">
                Ponto registrado
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                {PUNCH_LABELS[result.type]} às{" "}
                <strong className="font-mono font-semibold text-slate-950">{formatTimeInZone(result.recordedAt, timezone)}</strong>
              </p>

              <dl className="mt-4 border-y border-slate-200 text-left text-xs">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-2.5">
                  <dt className="font-mono text-[10px] font-semibold tracking-[0.08em] text-slate-500 uppercase">Localização</dt>
                  <dd>
                    <Badge
                      tone={result.locationStatus === "dentro" ? "success" : result.locationStatus === "fora" ? "warning" : "neutral"}
                    >
                      <MapPin className="size-3" /> {LOCATION_STATUS_LABELS[result.locationStatus]}
                    </Badge>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-2.5">
                  <dt className="font-mono text-[10px] font-semibold tracking-[0.08em] text-slate-500 uppercase">Prova facial</dt>
                  <dd className="flex items-center gap-1.5 font-medium text-slate-700">
                    <ShieldCheck className="size-3.5 text-brand-600" /> Mapa geométrico + aparência
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="font-mono text-[10px] font-semibold tracking-[0.08em] text-slate-500 uppercase">Horário oficial</dt>
                  <dd className="font-mono text-[11px] text-slate-700">{formatTimeInZone(result.recordedAt, timezone, true)}</dd>
                </div>
              </dl>

              {result.flags.length > 0 ? (
                <div className="mt-3 border border-amber-300 border-l-[3px] border-l-amber-500 bg-amber-50 px-3.5 py-3 text-left text-xs leading-relaxed text-amber-900">
                  <p className="font-semibold">O gestor verá este alerta:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {result.flags.map((flag) => (
                      <li key={flag}>{FLAG_LABELS[flag] ?? flag}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <Button variant="secondary" size="lg" className="mt-5 w-full" onClick={backToIdle}>
                <RefreshCw className="size-4" /> Registrar outra marcação
              </Button>
            </div>
          </div>
        ) : phase === "error" && error ? (
          <div className="animate-pop overflow-hidden rounded-xl border border-slate-300 border-t-[3px] border-t-red-700 bg-white text-center shadow-[5px_5px_0_rgba(20,22,18,0.08)]">
            <div className="p-5 sm:p-6">
              <span className="mx-auto flex size-14 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700">
                <CircleAlert className="size-7" />
              </span>
              <p className="eyebrow mt-5 text-red-700">Verificação interrompida</p>
              <h3 className="mt-1.5 font-display text-[1.65rem] leading-tight font-semibold tracking-[-0.015em] text-slate-950">
                Não foi possível registrar
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{error.message}</p>

              <div className="mt-5 flex flex-col gap-2">
                {error.code === "FACE_NOT_ENROLLED" ? (
                  <Button variant="accent" size="lg" onClick={() => router.push("/rosto")}>
                    <ScanFace className="size-4.5" /> Cadastrar meu rosto
                  </Button>
                ) : (
                  <Button variant="accent" size="lg" onClick={() => void start()}>
                    <Camera className="size-4.5" /> Tentar novamente
                  </Button>
                )}
                {error.code === "DUPLICATE_PUNCH" || error.code === "OUTSIDE_GEOFENCE" || error.code === "LOCATION_REQUIRED" ? (
                  <Button variant="secondary" size="lg" onClick={backToIdle}>
                    Escolher outro tipo
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          <div
            className={cn(
              "relative aspect-[4/4.35] w-full overflow-hidden rounded-xl border-2 bg-slate-900 transition-colors",
              showVideo ? "border-brand-600" : "border-slate-900",
            )}
          >
            {/* vídeo sempre montado para a câmera iniciar rápido */}
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              aria-label="Pré-visualização da câmera"
              className={cn(
                "absolute inset-0 h-full w-full -scale-x-100 object-cover transition-opacity duration-300",
                showVideo ? "opacity-100" : "opacity-0",
              )}
            />

            {/* estado inicial */}
            {!showVideo ? (
              <div className="absolute inset-0">
                <div className="bg-grid absolute inset-0 opacity-60" aria-hidden />
                <div className="absolute inset-x-0 top-0 flex items-center justify-between px-3 py-2.5">
                  <span className="font-mono text-[9px] font-semibold tracking-[0.14em] text-brand-50/55 uppercase">
                    Câmera · em espera
                  </span>
                  <span className="border border-brand-300/40 px-2 py-1 font-mono text-[9px] font-bold tracking-[0.12em] text-brand-300 uppercase">
                    Sem gravação
                  </span>
                </div>
                <div className="absolute inset-0 flex flex-col items-center justify-center px-7 pt-5 text-center">
                  <div className="relative flex size-28 items-center justify-center">
                    <span className="absolute inset-0 rounded-[50%] border border-dashed border-brand-300/55" aria-hidden />
                    <span className="absolute inset-5 rounded-[50%] border border-brand-300/25" aria-hidden />
                    <ScanFace className="size-9 text-brand-300" />
                  </div>
                  <p className="mt-6 font-display text-[1.55rem] leading-[1.08] font-semibold text-brand-50">
                    Sua câmera vai abrir aqui
                  </p>
                  <p className="mt-2 max-w-[255px] text-[12.5px] leading-relaxed text-brand-50/60">
                    Enquadre o rosto na moldura, pisque quando solicitado e aguarde a confirmação. Leva poucos
                    segundos.
                  </p>
                </div>
              </div>
            ) : null}

            {/* máscara + moldura oval */}
            {showVideo ? (
              <div className="absolute inset-0">
                <div
                  className={cn(
                    "absolute inset-x-[13%] top-[9%] bottom-[19%] rounded-[50%] border-[3px] transition-colors duration-300",
                    phase === "capture" || phase === "submitting"
                      ? "border-brand-300"
                      : phase === "blink"
                        ? "border-brand-300"
                        : "border-amber-300/90",
                    phase === "align" && "animate-pulse",
                  )}
                  style={{ boxShadow: "0 0 0 9999px rgba(26, 23, 18, 0.5)" }}
                  aria-hidden
                />
                {/* linha de varredura decorativa durante o alinhamento */}
                {phase === "align" || phase === "blink" ? (
                  <div className="pointer-events-none absolute inset-x-[16%] top-[11%] bottom-[21%] overflow-hidden rounded-[50%]" aria-hidden>
                    <div className="animate-scan h-1 w-full bg-gradient-to-r from-transparent via-brand-300/80 to-transparent" />
                  </div>
                ) : null}
                <div className="absolute inset-x-0 top-0 flex items-center justify-between px-3 py-2.5">
                  <span className="inline-flex items-center gap-1.5 bg-red-700 px-2 py-1 font-mono text-[9px] font-bold tracking-[0.14em] text-white uppercase">
                    <span className="size-1.5 rounded-full bg-white" aria-hidden /> Ao vivo
                  </span>
                  <span className="bg-slate-950/75 px-2 py-1 font-mono text-[9px] font-semibold tracking-[0.12em] text-brand-50/80 uppercase">
                    {phase === "model" || phase === "camera" || phase === "align"
                      ? "Etapa 1 · enquadrar"
                      : phase === "blink"
                        ? "Etapa 2 · piscar"
                        : "Etapa 3 · registrar"}
                  </span>
                </div>
              </div>
            ) : null}

            {/* faixa de mensagem */}
            {showVideo ? (
              <div className="absolute inset-x-0 bottom-0 border-t border-white/10 bg-slate-950/92 px-3 py-3">
                <div
                  className="flex items-center justify-center gap-2 text-center text-[13px] leading-snug font-medium text-brand-50"
                  role="status"
                  aria-live="polite"
                >
                  {isBusy ? (
                    <Loader2 className="size-4 shrink-0 animate-spin text-brand-300" />
                  ) : (
                    <ScanFace className="size-4 shrink-0 text-brand-300" />
                  )}
                  <span>{message}</span>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* passos */}
      {phase !== "success" && phase !== "error" ? (
        <ol className="mx-auto grid max-w-[360px] grid-cols-3 border-y border-slate-300 text-center">
          {[
            { n: 1, label: "Enquadrar" },
            { n: 2, label: "Piscar" },
            { n: 3, label: "Registrar" },
          ].map((s) => {
            const state = step > s.n ? "done" : step === s.n ? "current" : "todo";
            return (
              <li
                key={s.n}
                className={cn(
                  "relative flex flex-col items-center gap-1.5 px-2 py-3",
                  s.n > 1 && "border-l border-slate-300",
                  state === "todo" ? "text-slate-400" : "text-slate-900",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-md font-mono text-[10px] font-bold",
                    state === "done"
                      ? "bg-slate-900 text-brand-50"
                      : state === "current"
                        ? "bg-brand-400 text-slate-950"
                        : "border border-slate-300 bg-white text-slate-400",
                  )}
                >
                  {state === "done" ? <Check className="size-3" strokeWidth={3.5} /> : s.n}
                </span>
                <span className="font-mono text-[9.5px] font-semibold tracking-[0.1em] uppercase">{s.label}</span>
                {state === "current" ? <span className="absolute inset-x-0 -bottom-px h-[2px] bg-brand-500" aria-hidden /> : null}
              </li>
            );
          })}
        </ol>
      ) : null}

      {/* botão principal (fora dos estados de sucesso/erro, que têm os seus) */}
      {phase === "idle" ? (
        <Button
          variant="accent"
          size="lg"
          className="mx-auto flex h-13 w-full max-w-[360px] text-base shadow-[4px_4px_0_#141612] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
          onClick={() => void start()}
        >
          <Camera className="size-5" /> Registrar {PUNCH_LABELS[selectedType].toLowerCase()}
        </Button>
      ) : isActive ? (
        <Button variant="accent" size="lg" disabled loading className="mx-auto flex h-13 w-full max-w-[360px] text-base">
          {phase === "submitting" ? "Registrando…" : "Verificando rosto…"}
        </Button>
      ) : null}

      {/* status de localização e privacidade */}
      <div className="mx-auto grid max-w-[360px] grid-cols-2 gap-2.5 text-xs">
        <div className="flex items-start gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5">
          <MapPin
            className={cn(
              "mt-0.5 size-4 shrink-0",
              locationPhase === "ok" ? "text-brand-600" : locationPhase === "failed" ? "text-amber-600" : "text-slate-400",
            )}
          />
          <div className="min-w-0">
            <p className="font-mono text-[9.5px] font-semibold tracking-[0.08em] text-slate-500 uppercase">Localização</p>
            <p className="mt-0.5 leading-snug font-medium text-slate-700">{locationText}</p>
          </div>
        </div>
        <div className="flex items-start gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5">
          <Clock3 className="mt-0.5 size-4 shrink-0 text-brand-600" />
          <div className="min-w-0">
            <p className="font-mono text-[9.5px] font-semibold tracking-[0.08em] text-slate-500 uppercase">Horário</p>
            <p className="mt-0.5 leading-snug font-medium text-slate-700">Do servidor, sempre</p>
          </div>
        </div>
      </div>

      <p className="mx-auto flex max-w-[360px] items-start gap-2 border-t border-slate-200 pt-3 text-[11px] leading-relaxed text-slate-500">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" />
        A imagem da câmera não é enviada nem armazenada. O servidor recebe apenas o mapa vetorial do rosto (68 pontos
        geométricos + assinatura de 128 números) para confirmar a identidade.
      </p>
    </div>
  );
}
