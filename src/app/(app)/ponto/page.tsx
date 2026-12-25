import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { ArrowRight, Clock3, History, MapPin, ScanFace, TriangleAlert } from "lucide-react";
import { PunchPanel } from "@/components/punch-panel";
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { faceTemplates, timeRecords, workSites } from "@/db/app-schema";
import { FLAG_LABELS, LOCATION_STATUS_LABELS, PUNCH_LABELS } from "@/lib/constants";
import { requireMember } from "@/lib/session";
import {
  dayRangeUtc,
  formatClock,
  formatDateLong,
  formatDuration,
  nextPunchType,
  summarizeDay,
} from "@/lib/time";

export const metadata: Metadata = { title: "Registrar ponto" };
export const dynamic = "force-dynamic";

function greetingFor(timezone: string, now: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, hour: "numeric", hourCycle: "h23" }).format(now),
  );
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

const NO_FACE_STEPS = [
  ["01", "Consentir", "Leia e aceite o termo de biometria."],
  ["02", "Enquadrar", "Olhe de frente, em local bem iluminado."],
  ["03", "Mapear", "O navegador calcula o mapa; a foto fica no celular."],
];

export default async function PontoPage() {
  const ctx = await requireMember();
  const tz = ctx.organization.timezone;
  const now = new Date();
  const { start, end, dateKey } = dayRangeUtc(tz, now);
  const orgId = ctx.organization.id;

  const [templates, records, sites] = await Promise.all([
    db
      .select({ id: faceTemplates.id })
      .from(faceTemplates)
      .where(and(eq(faceTemplates.orgId, orgId), eq(faceTemplates.userId, ctx.userId)))
      .limit(1),
    db
      .select({
        id: timeRecords.id,
        type: timeRecords.type,
        recordedAt: timeRecords.recordedAt,
        locationStatus: timeRecords.locationStatus,
        flags: timeRecords.flags,
      })
      .from(timeRecords)
      .where(
        and(
          eq(timeRecords.orgId, orgId),
          eq(timeRecords.userId, ctx.userId),
          gte(timeRecords.recordedAt, start),
          lt(timeRecords.recordedAt, end),
        ),
      )
      .orderBy(asc(timeRecords.recordedAt)),
    db
      .select({ id: workSites.id, name: workSites.name })
      .from(workSites)
      .where(and(eq(workSites.orgId, orgId), eq(workSites.active, true))),
  ]);

  const hasFace = templates.length > 0;
  const summary = summarizeDay(records, { now });
  const nextType = nextPunchType(records);
  const firstName = ctx.userName.split(" ")[0];

  // Sede vinculada ao perfil: o funcionário só registra dentro da cerca dela.
  // Sem vínculo, valem todos os locais ativos da empresa.
  const assignedSiteId = ctx.membership.workSiteId;
  const assignedSites = assignedSiteId ? sites.filter((s) => s.id === assignedSiteId) : sites;
  const linkedSiteName = assignedSiteId ? (assignedSites[0]?.name ?? null) : null;
  const policyEnforced = ctx.organization.geofencePolicy !== "livre";
  const siteUnavailable = Boolean(assignedSiteId) && assignedSites.length === 0 && policyEnforced;
  const geofenceOn = policyEnforced && assignedSites.length > 0;

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-300 pb-5">
        <div>
          <p className="eyebrow text-brand-700">Meu ponto</p>
          <h1 className="mt-2 font-display text-[2.35rem] leading-none font-semibold tracking-[-0.025em] text-slate-950 sm:text-[3rem]">
            Registrar ponto
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            {greetingFor(tz, now)}, {firstName}. <span className="text-slate-400">·</span>{" "}
            <span className="first-letter:uppercase">{formatDateLong(dateKey, tz)}</span>
          </p>
        </div>
        {geofenceOn ? (
          <span className="mb-1 inline-flex items-center gap-1.5 border border-slate-900 bg-white px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.1em] text-slate-900 uppercase">
            <Clock3 className="size-3.5 text-brand-600" />{" "}
            {linkedSiteName ? `Cerca virtual · ${linkedSiteName}` : "Cerca virtual ativa"}
          </span>
        ) : null}
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_336px] lg:items-start">
        {/* Coluna principal */}
        <section className="overflow-hidden rounded-xl border border-slate-300 border-t-2 border-t-slate-900 bg-white shadow-[5px_5px_0_rgba(20,22,18,0.07)]">
          <div className="p-5 sm:p-6">
            {siteUnavailable ? (
              <div className="flex flex-col gap-6 py-1 sm:flex-row sm:items-start">
                <div className="flex size-20 shrink-0 items-center justify-center rounded-xl border-2 border-slate-900 bg-amber-50 text-amber-700 shadow-[4px_4px_0_#d96b43]">
                  <MapPin className="size-9" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="eyebrow text-brand-700">Sede indisponível</p>
                  <h2 className="mt-2 font-display text-[1.95rem] leading-[1.04] font-semibold tracking-[-0.02em] text-slate-950">
                    O local vinculado ao seu perfil está inativo
                  </h2>
                  <p className="mt-2.5 max-w-md text-sm leading-relaxed text-slate-600">
                    O registro de ponto está bloqueado até que o seu gestor reative o local de trabalho ou troque a sede
                    vinculada ao seu perfil em <strong className="font-semibold text-slate-900">Funcionários</strong>.
                  </p>
                </div>
              </div>
            ) : hasFace ? (
              <PunchPanel nextType={nextType} timezone={tz} />
            ) : (
              <div className="flex flex-col gap-6 py-1 sm:flex-row sm:items-start">
                <div className="flex size-20 shrink-0 items-center justify-center rounded-xl border-2 border-slate-900 bg-slate-900 text-brand-300 shadow-[4px_4px_0_#d96b43]">
                  <ScanFace className="size-9" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="eyebrow text-brand-700">Antes do primeiro registro</p>
                  <h2 className="mt-2 font-display text-[1.95rem] leading-[1.04] font-semibold tracking-[-0.02em] text-slate-950">
                    Cadastre o mapa do seu rosto para começar
                  </h2>
                  <p className="mt-2.5 max-w-md text-sm leading-relaxed text-slate-600">
                    Antes do primeiro registro, você faz uma única captura facial. O navegador transforma o rosto em
                    um mapa de pontos e números; a imagem não é enviada nem guardada.
                  </p>

                  <ol className="mt-5 border-t border-slate-200">
                    {NO_FACE_STEPS.map(([n, title, text]) => (
                      <li key={n} className="grid grid-cols-[2rem_5.5rem_1fr] items-baseline gap-2 border-b border-slate-200 py-2.5">
                        <span className="font-mono text-[10px] font-bold text-brand-600">{n}</span>
                        <span className="font-display text-[15px] font-semibold text-slate-900">{title}</span>
                        <span className="text-xs leading-relaxed text-slate-500">{text}</span>
                      </li>
                    ))}
                  </ol>

                  <Link
                    href="/rosto"
                    className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand-400 px-6 text-sm font-semibold text-slate-950 shadow-[4px_4px_0_#141612] transition hover:bg-brand-300 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
                  >
                    <ScanFace className="size-4.5" /> Cadastrar meu rosto <ArrowRight className="size-4" />
                  </Link>
                  <p className="mt-3 text-xs leading-relaxed text-slate-500">
                    Sem o cadastro facial não é possível registrar o ponto neste aparelho.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Coluna lateral */}
        <aside className="space-y-5">
          <section className="overflow-hidden rounded-xl border border-slate-300 bg-white">
            <div className="flex items-center justify-between bg-slate-900 px-5 py-3 text-brand-50">
              <h2 className="font-mono text-[10px] font-semibold tracking-[0.14em] text-brand-200 uppercase">
                Resumo de hoje
              </h2>
              <span className="font-mono text-[10px] text-brand-50/55">{formatClock(now, tz)}</span>
            </div>
            <div className="p-5">
              <dl className="grid grid-cols-2 divide-x divide-slate-200 border-b border-slate-200 pb-4">
                <div className="pr-3">
                  <dt className="font-mono text-[9.5px] font-semibold tracking-[0.08em] text-slate-500 uppercase">
                    Trabalhadas
                  </dt>
                  <dd className="mt-1 font-display text-[2rem] leading-none font-semibold tracking-[-0.02em] text-brand-700">
                    {formatDuration(summary.workedMs)}
                  </dd>
                </div>
                <div className="pl-4">
                  <dt className="font-mono text-[9.5px] font-semibold tracking-[0.08em] text-slate-500 uppercase">
                    Intervalo
                  </dt>
                  <dd className="mt-1 font-display text-[2rem] leading-none font-semibold tracking-[-0.02em] text-slate-900">
                    {formatDuration(summary.intervalMs)}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                {summary.openSince ? (
                  <Badge tone="success">
                    <span className="size-1.5 rounded-full bg-emerald-600" />
                    Trabalhando desde {formatClock(summary.openSince, tz)}
                  </Badge>
                ) : summary.firstIn ? (
                  <Badge tone="neutral">
                    Fora desde {summary.lastOut ? formatClock(summary.lastOut, tz) : "—"}
                  </Badge>
                ) : (
                  <span className="text-slate-500">Nenhuma marcação hoje.</span>
                )}
                {summary.onBreakSince ? <Badge tone="warning">Em intervalo desde {formatClock(summary.onBreakSince, tz)}</Badge> : null}
              </div>

              {summary.inconsistent ? (
                <p className="mt-4 flex items-start gap-2 border-l-[3px] border-amber-500 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                  Há marcações fora de ordem hoje. O gestor verá um aviso no relatório.
                </p>
              ) : null}
            </div>
          </section>

          <section className="rounded-xl border border-slate-300 bg-white p-5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <h2 className="font-display text-[21px] leading-none font-semibold tracking-[-0.01em] text-slate-950">
                Marcações de hoje
              </h2>
              <Link
                href="/historico"
                className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-[0.06em] text-brand-700 uppercase hover:text-brand-900"
              >
                <History className="size-3.5" /> Espelho
              </Link>
            </div>

            {records.length === 0 ? (
              <div className="flex flex-col items-center px-2 py-8 text-center">
                <span className="flex size-10 items-center justify-center rounded-lg border border-dashed border-slate-300 text-slate-400">
                  <Clock3 className="size-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-slate-700">Seu dia começa aqui</p>
                <p className="mt-1 max-w-[220px] text-xs leading-relaxed text-slate-500">
                  As marcações de hoje aparecerão nesta lista, com horário e status da localização.
                </p>
              </div>
            ) : (
              <ol className="divide-y divide-slate-200">
                {records.map((record) => (
                  <li key={record.id} className="flex items-start gap-3 py-3 first:pt-3 last:pb-0">
                    <span className="w-12 shrink-0 font-mono text-[13px] leading-5 font-bold text-slate-950 tabular-nums">
                      {formatClock(record.recordedAt, tz)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] leading-5 font-semibold text-slate-900">{PUNCH_LABELS[record.type]}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge
                          tone={
                            record.locationStatus === "dentro"
                              ? "success"
                              : record.locationStatus === "fora"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {LOCATION_STATUS_LABELS[record.locationStatus]}
                        </Badge>
                        {(record.flags ?? []).map((flag) => (
                          <Badge key={flag} tone="warning">
                            <TriangleAlert className="size-3" /> {FLAG_LABELS[flag] ?? flag}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {!hasFace ? (
            <p className="border-l-2 border-brand-500 bg-white/60 px-4 py-3 text-xs leading-relaxed text-slate-600">
              <strong className="font-semibold text-slate-800">Dica:</strong> faça o cadastro em um lugar bem
              iluminado, sem boné ou máscara. O mapa fica salvo para os próximos registros.
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
