"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Camera,
  Check,
  CircleAlert,
  Loader2,
  Lock,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { normalizeLandmarks } from "@/lib/face";
import {
  ALIGNMENT_MESSAGES,
  cameraErrorMessage,
  checkAlignment,
  descriptorToArray,
  detectFaceWithDescriptor,
  detectOneFace,
  loadFaceApi,
  stopMediaStream,
  type Alignment,
  type FaceApi,
} from "@/lib/face-client";
import { cn } from "@/lib/utils";

type Mode = "status" | "consent" | "capture" | "done";

const SAMPLE_HINTS = [
  "Olhe de frente para a câmera",
  "Vire levemente o rosto para um lado",
  "Agora vire levemente para o outro lado",
];

function formatConsentDate(iso: string | null, timeZone: string): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone }).format(new Date(iso));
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

export function FaceEnroll({
  hasFace,
  sampleCount,
  consentAt,
  consentVersion,
  consentVersionCurrent,
  timezone,
  requiredSamples,
}: {
  hasFace: boolean;
  sampleCount: number;
  consentAt: string | null;
  consentVersion: string | null;
  consentVersionCurrent: string;
  timezone: string;
  requiredSamples: number;
}) {
  const router = useRouter();

  const [mode, setMode] = useState<Mode>(() => (hasFace ? "status" : "consent"));
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [samples, setSamples] = useState<number[][]>([]);
  const [alignment, setAlignment] = useState<Alignment | "idle">("idle");
  const [cameraActive, setCameraActive] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faceapiRef = useRef<FaceApi | null>(null);
  const loopIdRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const samplesRef = useRef<number[][]>([]);
  const geometriesRef = useRef<number[][]>([]);
  const capturingRef = useRef(false);

  // Se o rosto foi apagado (ex.: após DELETE), volta para o consentimento.
  useEffect(() => {
    if (!hasFace && mode === "status") setMode("consent");
  }, [hasFace, mode]);

  useEffect(() => {
    return () => {
      loopIdRef.current += 1;
      if (timerRef.current) clearTimeout(timerRef.current);
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  function stopCamera() {
    loopIdRef.current += 1;
    if (timerRef.current) clearTimeout(timerRef.current);
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
    setAlignment("idle");
  }

  function resetSamples() {
    samplesRef.current = [];
    geometriesRef.current = [];
    setSamples([]);
    setNotice(null);
  }

  async function startCapture() {
    setError(null);
    setInfo(null);
    resetSamples();
    setMode("capture");
    setAlignment("idle");

    const runId = ++loopIdRef.current;

    try {
      const faceapi = faceapiRef.current ?? (await loadFaceApi());
      faceapiRef.current = faceapi;
      if (loopIdRef.current !== runId) return;

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw Object.assign(new Error("getUserMedia indisponível"), { name: "NotSupportedError" });
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      });
      if (loopIdRef.current !== runId) {
        stopMediaStream(stream);
        return;
      }
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) {
        stopCamera();
        return;
      }
      video.srcObject = stream;
      video.muted = true;
      try {
        await video.play();
      } catch {
        // segue; o vídeo costuma iniciar no primeiro frame
      }
      await waitForVideo(video, 5_000);
      if (loopIdRef.current !== runId) return;

      setCameraActive(true);
      void alignmentLoop(runId, faceapi);
    } catch (err) {
      if (loopIdRef.current !== runId) return;
      stopCamera();
      const name = (err as { name?: string } | null)?.name;
      setError(
        name === "NotSupportedError"
          ? "Este navegador não permite usar a câmera. Abra em um navegador atualizado (Chrome, Safari ou Edge)."
          : cameraErrorMessage(err),
      );
    }
  }

  async function alignmentLoop(runId: number, faceapi: FaceApi) {
    const video = videoRef.current;
    if (!video || loopIdRef.current !== runId) return;
    if (video.readyState < 2 || video.videoWidth === 0) {
      timerRef.current = setTimeout(() => void alignmentLoop(runId, faceapi), 150);
      return;
    }

    const res = await detectOneFace(faceapi, video);
    if (loopIdRef.current !== runId) return;

    const next: Alignment = res ? checkAlignment(res.box, video.videoWidth, video.videoHeight) : "no-face";
    setAlignment((prev) => (prev === next ? prev : next));

    timerRef.current = setTimeout(() => void alignmentLoop(runId, faceapi), 170);
  }

  async function captureSample() {
    const faceapi = faceapiRef.current;
    const video = videoRef.current;
    if (!faceapi || !video || capturingRef.current || submitting || !cameraActive) return;
    if (samplesRef.current.length >= requiredSamples) return;

    capturingRef.current = true;
    setCapturing(true);
    setNotice(null);

    try {
      const full = await detectFaceWithDescriptor(faceapi, video);
      if (loopIdRef.current === 0 || !videoRef.current) return;

      if (!full || !full.descriptor) {
        setNotice("Não foi possível capturar o rosto. Mantenha-se enquadrado e tente novamente.");
        return;
      }
      const a = checkAlignment(full.detection.box, video.videoWidth, video.videoHeight);
      if (a !== "ok") {
        setAlignment(a);
        setNotice(ALIGNMENT_MESSAGES[a]);
        return;
      }

      const descriptor = descriptorToArray(full.descriptor);
      let geometry: number[];
      try {
        geometry = normalizeLandmarks(full.landmarks.positions);
      } catch {
        setNotice("Não foi possível mapear os pontos do rosto. Mantenha-se enquadrado e tente novamente.");
        return;
      }
      const next = [...samplesRef.current, descriptor];
      const nextGeometries = [...geometriesRef.current, geometry];
      samplesRef.current = next;
      geometriesRef.current = nextGeometries;
      setSamples(next);

      if (next.length >= requiredSamples) {
        stopCamera();
        await submitEnrollment(next, nextGeometries);
      }
    } finally {
      capturingRef.current = false;
      setCapturing(false);
    }
  }

  async function submitEnrollment(descriptors: number[][], geometries: number[][]) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/rosto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          descriptors,
          geometries,
          consent: true,
          consentVersion: consentVersionCurrent,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      if (!res.ok) {
        resetSamples();
        setError(data.error ?? "Não foi possível cadastrar o rosto. Tente novamente.");
        return;
      }
      setMode("done");
      router.refresh();
    } catch {
      resetSamples();
      setError("Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteFace() {
    if (!window.confirm("Apagar os dados faciais? Sem eles não será possível registrar o ponto até cadastrar novamente.")) {
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch("/api/rosto", { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível apagar os dados faciais.");
        return;
      }
      setMode("consent");
      setAccepted(false);
      resetSamples();
      setInfo("Seus dados faciais foram apagados e o consentimento foi revogado.");
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.");
    } finally {
      setDeleting(false);
    }
  }

  function cancelCapture() {
    stopCamera();
    resetSamples();
    setError(null);
    setMode(hasFace ? "status" : "consent");
  }

  const currentPose = SAMPLE_HINTS[Math.min(samples.length, requiredSamples - 1)];
  const aligned = alignment === "ok" || alignment === "idle";
  const alignmentMessage = alignment === "idle" ? "Abrindo a câmera…" : ALIGNMENT_MESSAGES[alignment];

  /* --------------------------------- RENDER --------------------------------- */

  return (
    <div className="space-y-4">
      {info ? <Alert tone="success">{info}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}

      {/* ------------------------------- STATUS ------------------------------- */}
      {mode === "status" ? (
        <div className="overflow-hidden rounded-xl border border-slate-300 border-t-[3px] border-t-brand-500 bg-white shadow-[4px_4px_0_rgba(20,22,18,0.07)]">
          <div className="p-5 sm:p-7">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <div className="relative shrink-0">
                <span className="flex size-16 items-center justify-center rounded-lg border-2 border-slate-900 bg-slate-900 text-brand-300 shadow-[3px_3px_0_#d96b43]">
                  <ScanFace className="size-8" />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="eyebrow text-brand-700">Cadastro ativo</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-[1.75rem] leading-none font-semibold tracking-[-0.015em] text-slate-950">
                    Rosto mapeado
                  </h2>
                  <Badge tone="success">
                    <Check className="size-3" strokeWidth={3.5} /> Ativo
                  </Badge>
                </div>
                <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
                  Você já pode registrar o ponto pelo celular. {sampleCount} mapa{sampleCount === 1 ? "" : "s"} do
                  rosto guardado{sampleCount === 1 ? "" : "s"}, nenhuma foto.
                </p>

                <dl className="mt-5 grid gap-px overflow-hidden rounded-lg border border-slate-300 bg-slate-300 text-xs sm:grid-cols-2">
                  <div className="bg-[#f7f4ee] px-3.5 py-3">
                    <dt className="font-mono text-[9.5px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
                      Consentimento
                    </dt>
                    <dd className="mt-1 font-medium text-slate-800">
                      {formatConsentDate(consentAt, timezone) ?? "—"}
                      {consentVersion ? <span className="text-slate-500"> · v{consentVersion}</span> : null}
                    </dd>
                  </div>
                  <div className="bg-[#f7f4ee] px-3.5 py-3">
                    <dt className="font-mono text-[9.5px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
                      O que guardamos
                    </dt>
                    <dd className="mt-1 font-medium text-slate-800">
                      Mapa: 68 pontos + 128 números de aparência
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setError(null);
                      setInfo(null);
                      setAccepted(false);
                      setMode("consent");
                    }}
                  >
                    <RefreshCw className="size-4" /> Recadastrar rosto
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-red-700 hover:bg-red-50 hover:text-red-800"
                    loading={deleting}
                    onClick={() => void deleteFace()}
                  >
                    {!deleting ? <Trash2 className="size-4" /> : null} Apagar meu rosto
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ------------------------------- CONSENT ------------------------------- */}
      {mode === "consent" ? (
        <div className="overflow-hidden rounded-xl border border-slate-300 border-t-[3px] border-t-slate-900 bg-white shadow-[4px_4px_0_rgba(20,22,18,0.07)]">
          <div className="flex items-center gap-3.5 border-b border-slate-200 bg-[#f7f4ee] px-5 py-4 sm:px-7">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md border border-slate-900 bg-slate-900 text-brand-300">
              <Lock className="size-4.5" />
            </span>
            <div>
              <p className="eyebrow text-brand-700">Termo de biometria</p>
              <h2 className="mt-0.5 font-display text-[1.4rem] leading-none font-semibold tracking-[-0.01em] text-slate-950">
                Consentimento para uso do mapa facial
              </h2>
            </div>
          </div>

          <div className="p-5 sm:p-7">
            <dl className="space-y-4 text-sm leading-relaxed text-slate-700">
              <div className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-4">
                <dt className="font-mono text-[10px] font-semibold tracking-[0.12em] text-slate-500 uppercase sm:pt-1">
                  O que guardamos
                </dt>
                <dd>
                  <strong className="font-semibold text-slate-950">Um mapa matemático do seu rosto</strong> — 68 pontos
                  de geometria normalizados (136 números) e uma assinatura de aparência de 128 números — calculado no
                  seu próprio celular. A foto e o vídeo da câmera{" "}
                  <strong className="font-semibold text-slate-950">não são enviados nem armazenados</strong>.
                </dd>
              </div>
              <div className="grid gap-1 border-t border-slate-200 pt-4 sm:grid-cols-[9rem_1fr] sm:gap-4">
                <dt className="font-mono text-[10px] font-semibold tracking-[0.12em] text-slate-500 uppercase sm:pt-1">
                  Para quê
                </dt>
                <dd>Exclusivamente confirmar sua identidade nas marcações de ponto da empresa.</dd>
              </div>
              <div className="grid gap-1 border-t border-slate-200 pt-4 sm:grid-cols-[9rem_1fr] sm:gap-4">
                <dt className="font-mono text-[10px] font-semibold tracking-[0.12em] text-slate-500 uppercase sm:pt-1">
                  Base legal
                </dt>
                <dd>
                  Seu consentimento livre e esclarecido (LGPD, art. 7º, I e art. 11, I). Você pode revogá-lo a qualquer
                  momento apagando os dados nesta mesma tela.
                </dd>
              </div>
              <div className="grid gap-1 border-t border-slate-200 pt-4 sm:grid-cols-[9rem_1fr] sm:gap-4">
                <dt className="font-mono text-[10px] font-semibold tracking-[0.12em] text-slate-500 uppercase sm:pt-1">
                  Por quanto tempo
                </dt>
                <dd>
                  Enquanto você estiver vinculado à empresa. Ao apagar seus dados faciais ou ser desligado, os mapas são
                  removidos.
                </dd>
              </div>
            </dl>

            <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-lg border border-slate-300 bg-[#f7f4ee] p-4 transition hover:border-brand-500">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                className="mt-0.5 size-5 shrink-0 rounded border-slate-400 accent-brand-600"
              />
              <span className="text-sm leading-relaxed text-slate-700">
                Li e concordo com o tratamento do meu mapa facial exclusivamente para registro de ponto, nos termos
                acima.
              </span>
            </label>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {hasFace ? (
                <Button variant="ghost" onClick={() => setMode("status")}>
                  Cancelar
                </Button>
              ) : null}
              <Button
                size="lg"
                variant="accent"
                disabled={!accepted}
                onClick={() => void startCapture()}
                className="shadow-[4px_4px_0_#141612] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
              >
                <Camera className="size-4.5" /> Concordar e abrir a câmera
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ------------------------------- CAPTURE ------------------------------- */}
      {mode === "capture" ? (
        <div className="overflow-hidden rounded-xl border border-slate-300 border-t-[3px] border-t-brand-500 bg-white p-5 shadow-[4px_4px_0_rgba(20,22,18,0.07)] sm:p-6">
          {/* progresso */}
          <div className="mx-auto flex w-full max-w-sm items-end justify-between gap-3">
            <div>
              <p className="eyebrow text-brand-700">Mapeamento do rosto</p>
              <p className="mt-1 font-display text-[1.35rem] leading-none font-semibold text-slate-950">
                Captura {Math.min(samples.length + 1, requiredSamples)}{" "}
                <span className="text-slate-400">de {requiredSamples}</span>
              </p>
              <p className="mt-1.5 text-xs text-slate-600">{currentPose}</p>
            </div>
            <div
              className="flex items-center gap-1.5"
              aria-label={`${samples.length} de ${requiredSamples} capturas feitas`}
            >
              {Array.from({ length: requiredSamples }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    "flex size-7 items-center justify-center rounded-md border font-mono text-[11px] font-bold transition",
                    i < samples.length
                      ? "border-slate-900 bg-slate-900 text-brand-50"
                      : i === samples.length
                        ? "border-brand-600 bg-brand-50 text-brand-700"
                        : "border-slate-300 bg-white text-slate-400",
                  )}
                >
                  {i < samples.length ? <Check className="size-3.5" strokeWidth={3.5} /> : i + 1}
                </span>
              ))}
            </div>
          </div>

          {/* câmera */}
          <div className="relative mx-auto mt-4 aspect-[4/4.3] w-full max-w-sm overflow-hidden rounded-xl border-2 border-slate-900 bg-slate-900 sm:max-w-[380px]">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              aria-label="Pré-visualização da câmera para cadastro facial"
              className={cn(
                "absolute inset-0 h-full w-full -scale-x-100 object-cover transition-opacity",
                cameraActive ? "opacity-100" : "opacity-0",
              )}
            />

            {!cameraActive ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                {error ? (
                  <>
                    <CircleAlert className="size-9 text-red-400" />
                    <p className="text-sm font-medium text-white">Não foi possível abrir a câmera</p>
                  </>
                ) : (
                  <>
                    <Loader2 className="size-8 animate-spin text-brand-300" />
                    <p className="text-sm font-medium text-white">Preparando a câmera…</p>
                    <p className="text-xs text-white/60">Autorize o uso da câmera quando o navegador perguntar.</p>
                  </>
                )}
              </div>
            ) : null}

            {cameraActive ? (
              <>
                <div
                  className={cn(
                    "absolute inset-x-[13%] top-[8%] bottom-[16%] rounded-[50%] border-[3px] transition-colors duration-200",
                    aligned ? "border-brand-300" : "border-amber-300/90",
                  )}
                  style={{ boxShadow: "0 0 0 9999px rgba(26, 23, 18, 0.5)" }}
                  aria-hidden
                />
                <div className="absolute inset-x-0 top-0 flex items-center justify-between px-3 py-2.5">
                  <span className="inline-flex items-center gap-1.5 bg-red-700 px-2 py-1 font-mono text-[9px] font-bold tracking-[0.14em] text-white uppercase">
                    <span className="size-1.5 rounded-full bg-white" aria-hidden /> Ao vivo
                  </span>
                  <span className="bg-slate-950/75 px-2 py-1 font-mono text-[9px] font-semibold tracking-[0.12em] text-brand-50/80 uppercase">
                    Sem gravação
                  </span>
                </div>
                <div className="absolute inset-x-0 bottom-0 border-t border-white/10 bg-slate-950/92 px-3 py-3">
                  <div
                    className="flex items-center justify-center gap-2 text-center text-[13px] leading-snug font-medium text-brand-50"
                    role="status"
                    aria-live="polite"
                  >
                    {aligned ? (
                      <Check className="size-4 shrink-0 text-brand-300" strokeWidth={3} />
                    ) : (
                      <ScanFace className="size-4 shrink-0 text-brand-300" />
                    )}
                    <span>{alignmentMessage}</span>
                  </div>
                </div>
              </>
            ) : null}
          </div>

          {notice ? (
            <p
              className="mx-auto mt-3 flex max-w-sm items-start gap-2 border-l-[3px] border-amber-500 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900"
              role="status"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" /> {notice}
            </p>
          ) : null}

          <div className="mx-auto mt-4 flex w-full max-w-sm flex-col gap-2">
            {error ? (
              <Button size="lg" variant="accent" onClick={() => void startCapture()}>
                <RefreshCw className="size-4.5" /> Tentar novamente
              </Button>
            ) : (
              <Button
                size="lg"
                variant="accent"
                className="h-13 w-full text-base shadow-[4px_4px_0_#141612] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
                disabled={!cameraActive || !aligned || capturing || submitting}
                loading={capturing || submitting}
                onClick={() => void captureSample()}
              >
                {!capturing && !submitting ? <Camera className="size-5" /> : null}
                {submitting
                  ? "Salvando cadastro…"
                  : `Capturar ${Math.min(samples.length + 1, requiredSamples)} de ${requiredSamples}`}
              </Button>
            )}
            <Button variant="ghost" onClick={cancelCapture} disabled={capturing || submitting}>
              Cancelar
            </Button>
          </div>

          <p className="mx-auto mt-4 flex max-w-sm items-start gap-2 border-t border-slate-200 pt-3 text-[11px] leading-relaxed text-slate-500">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" />
            Faça as capturas em um lugar bem iluminado, sem boné, máscara ou óculos escuros. A imagem fica somente no
            seu aparelho.
          </p>
        </div>
      ) : null}

      {/* -------------------------------- DONE -------------------------------- */}
      {mode === "done" ? (
        <div className="animate-pop overflow-hidden rounded-xl border border-slate-300 border-t-[3px] border-t-brand-500 bg-white p-7 text-center shadow-[5px_5px_0_rgba(20,22,18,0.08)] sm:p-9">
          <div className="mx-auto flex size-16 -rotate-3 items-center justify-center rounded-lg bg-brand-400 text-slate-950 shadow-[3px_3px_0_#141612]">
            <Check className="size-9" strokeWidth={3} />
          </div>
          <p className="eyebrow mt-5 text-brand-700">Cadastro concluído</p>
          <h2 className="mt-1.5 font-display text-[2rem] leading-none font-semibold tracking-[-0.02em] text-slate-950">
            Mapa facial salvo
          </h2>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-slate-600">
            Pronto. Agora é só ir para a tela de ponto e registrar sua primeira marcação com a câmera.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Link
              href="/ponto"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand-400 px-6 text-sm font-semibold text-slate-950 shadow-[4px_4px_0_#141612] transition hover:bg-brand-300 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
            >
              Ir para o ponto <ArrowRight className="size-4.5" />
            </Link>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => {
                setAccepted(false);
                setMode("consent");
              }}
            >
              Recadastrar
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
