import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, eq, gte, lt, sql } from "drizzle-orm";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Check,
  CircleAlert,
  Clock3,
  FileClock,
  KeyRound,
  MapPin,
  ScanFace,
  TriangleAlert,
  Users,
} from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { faceTemplates, memberships, timeRecords, workSites } from "@/db/app-schema";
import type { PunchType } from "@/db/app-schema";
import { user } from "@/db/auth-schema";
import { FLAG_LABELS, LOCATION_STATUS_LABELS, PUNCH_LABELS, ROLE_LABELS } from "@/lib/constants";
import { requireManager } from "@/lib/session";
import {
  dateKeyInTz,
  dayRangeUtc,
  formatClock,
  formatDayMonth,
  formatDuration,
  formatWeekdayShort,
  summarizeDay,
} from "@/lib/time";
import { cn, initials } from "@/lib/utils";

export const metadata: Metadata = { title: "Visão geral" };
export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const ctx = await requireManager();
  const orgId = ctx.organization.id;
  const tz = ctx.organization.timezone;
  const now = new Date();
  const { start, end } = dayRangeUtc(tz, now);
  const weekDayKeys = Array.from({ length: 7 }, (_, i) =>
    dateKeyInTz(new Date(now.getTime() - (6 - i) * 86_400_000), tz),
  );
  const weekStart = dayRangeUtc(tz, new Date(now.getTime() - 6 * 86_400_000)).start;

  const [teamRows, faceRows, sitesRows, todayAgg, recent, myFaces, todayRecords, weekRecords] = await Promise.all([
    db
      .select({
        id: memberships.id,
        userId: memberships.userId,
        role: memberships.role,
        active: memberships.active,
        name: user.name,
      })
      .from(memberships)
      .innerJoin(user, eq(memberships.userId, user.id))
      .where(eq(memberships.orgId, orgId)),
    db
      .select({ userId: faceTemplates.userId, total: sql<number>`count(*)::int` })
      .from(faceTemplates)
      .where(eq(faceTemplates.orgId, orgId))
      .groupBy(faceTemplates.userId),
    db
      .select({ id: workSites.id, active: workSites.active })
      .from(workSites)
      .where(eq(workSites.orgId, orgId)),
    db
      .select({
        total: sql<number>`count(*)::int`,
        flagged: sql<number>`count(*) filter (where coalesce(jsonb_array_length(${timeRecords.flags}), 0) > 0)::int`,
      })
      .from(timeRecords)
      .where(and(eq(timeRecords.orgId, orgId), gte(timeRecords.recordedAt, start), lt(timeRecords.recordedAt, end))),
    db
      .select({
        id: timeRecords.id,
        type: timeRecords.type,
        recordedAt: timeRecords.recordedAt,
        locationStatus: timeRecords.locationStatus,
        flags: timeRecords.flags,
        employeeName: user.name,
      })
      .from(timeRecords)
      .innerJoin(user, eq(timeRecords.userId, user.id))
      .where(eq(timeRecords.orgId, orgId))
      .orderBy(desc(timeRecords.recordedAt))
      .limit(8),
    db
      .select({ id: faceTemplates.id })
      .from(faceTemplates)
      .where(and(eq(faceTemplates.orgId, orgId), eq(faceTemplates.userId, ctx.userId)))
      .limit(1),
    db
      .select({ userId: timeRecords.userId, type: timeRecords.type, recordedAt: timeRecords.recordedAt })
      .from(timeRecords)
      .where(and(eq(timeRecords.orgId, orgId), gte(timeRecords.recordedAt, start), lt(timeRecords.recordedAt, end)))
      .orderBy(asc(timeRecords.recordedAt)),
    db
      .select({ recordedAt: timeRecords.recordedAt })
      .from(timeRecords)
      .where(and(eq(timeRecords.orgId, orgId), gte(timeRecords.recordedAt, weekStart), lt(timeRecords.recordedAt, end))),
  ]);

  const activeTeam = teamRows.filter((m) => m.active);
  const withFace = new Set(faceRows.filter((f) => f.total > 0).map((f) => f.userId));
  const pendingFace = activeTeam.filter((m) => !withFace.has(m.userId)).length;
  const activeSites = sitesRows.filter((s) => s.active).length;
  const today = todayAgg[0] ?? { total: 0, flagged: 0 };

  // Situação de cada funcionário ativo hoje.
  const todayByUser = new Map<string, { type: PunchType; recordedAt: Date }[]>();
  for (const r of todayRecords) {
    const list = todayByUser.get(r.userId);
    if (list) list.push(r);
    else todayByUser.set(r.userId, [r]);
  }
  type WorkState = "working" | "break" | "done" | "none";
  const STATE_RANK: Record<WorkState, number> = { working: 0, break: 1, none: 2, done: 3 };
  const teamToday = activeTeam
    .map((m) => {
      const recs = todayByUser.get(m.userId) ?? [];
      const s = summarizeDay(recs, { now, countOpen: false });
      const state: WorkState = s.openSince ? "working" : s.onBreakSince ? "break" : recs.length > 0 ? "done" : "none";
      return { ...m, punches: recs.length, state, since: s.openSince ?? s.onBreakSince ?? null };
    })
    .sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || a.name.localeCompare(b.name, "pt-BR"));
  const workingNow = teamToday.filter((m) => m.state === "working").length;
  const onBreakNow = teamToday.filter((m) => m.state === "break").length;
  const withoutPunch = teamToday.filter((m) => m.state === "none").length;

  // Marcações por dia nos últimos 7 dias.
  const weekCounts = new Map<string, number>(weekDayKeys.map((k) => [k, 0]));
  for (const r of weekRecords) {
    const k = dateKeyInTz(r.recordedAt, tz);
    const current = weekCounts.get(k);
    if (current !== undefined) weekCounts.set(k, current + 1);
  }
  const weekSeries = weekDayKeys.map((k) => ({
    key: k,
    count: weekCounts.get(k) ?? 0,
    isToday: k === dateKeyInTz(now, tz),
  }));
  const weekMax = Math.max(1, ...weekSeries.map((d) => d.count));
  const weekTotal = weekSeries.reduce((n, d) => n + d.count, 0);

  const checklist = [
    {
      done: activeSites > 0,
      title: "Cadastre pelo menos um local de trabalho",
      text: "Sem local ativo a cerca virtual não é aplicada. Você pode usar a localização atual ao cadastrar.",
      href: "/admin/locais",
      cta: "Cadastrar local",
    },
    {
      done: activeTeam.length > 1,
      title: "Convide o time com o código da empresa",
      text: "Cada funcionário cria a conta, entra com o código e cadastra o rosto com consentimento.",
      href: "/admin/funcionarios",
      cta: "Ver funcionários",
    },
    {
      done: myFaces.length > 0,
      title: "Cadastre o seu próprio rosto",
      text: "Você também pode registrar ponto pelo celular usando o mapa facial.",
      href: "/rosto",
      cta: "Cadastrar meu rosto",
    },
  ];
  const pendingChecklist = checklist.filter((c) => !c.done);

  const metrics = [
    {
      label: "Equipe ativa",
      icon: Users,
      value: activeTeam.length,
      hint:
        teamRows.length - activeTeam.length > 0
          ? `${teamRows.length - activeTeam.length} desativado(s)`
          : pendingFace > 0
            ? `${pendingFace} sem rosto cadastrado`
            : "Todos com rosto cadastrado",
      warn: false,
    },
    {
      label: "Locais ativos",
      icon: MapPin,
      value: activeSites,
      hint: activeSites === 0 ? "Cerca virtual não aplicada" : "Cerca virtual em funcionamento",
      warn: activeSites === 0,
    },
    {
      label: "Marcações hoje",
      icon: Clock3,
      value: today.total,
      hint: "Registradas pelo relógio do servidor",
      warn: false,
    },
    {
      label: "Alertas hoje",
      icon: TriangleAlert,
      value: today.flagged,
      hint: today.flagged > 0 ? "Revise antes de fechar o mês" : "Nenhum alerta para revisar",
      warn: today.flagged > 0,
    },
  ];

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-300 pb-5">
        <div>
          <p className="eyebrow text-brand-700">Gestão</p>
          <h1 className="mt-2 font-display text-[2.1rem] leading-none font-semibold tracking-[-0.025em] text-slate-950 sm:text-[2.75rem]">
            {ctx.organization.name}
          </h1>
          <p className="mt-3 text-sm text-slate-600">
            Você entra como <strong className="font-semibold text-slate-900">{ROLE_LABELS[ctx.membership.role]}</strong>.
            Resumo de hoje, <span className="font-mono text-slate-800">{formatClock(now, tz)}</span>.
          </p>
        </div>
        <Link
          href="/ponto"
          className="inline-flex h-11 items-center gap-2 rounded-lg border-2 border-slate-900 bg-white px-4 text-sm font-semibold text-slate-950 shadow-[3px_3px_0_#141612] transition hover:bg-slate-900 hover:text-brand-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
        >
          <ScanFace className="size-4.5" /> Registrar meu ponto
        </Link>
      </header>

      {/* Métricas */}
      <dl className="grid overflow-hidden rounded-lg border border-slate-300 bg-slate-300 sm:grid-cols-2 sm:gap-px xl:grid-cols-4">
        {metrics.map(({ label, icon: Icon, value, hint, warn }, i) => (
          <div
            key={label}
            className={cn(
              "relative bg-white px-5 py-4",
              i > 0 && "border-t border-slate-300 sm:border-t-0",
              i > 1 && "xl:border-l xl:border-slate-300",
              warn && "before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-amber-500",
            )}
          >
            <dt className="flex items-center justify-between font-mono text-[9.5px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
              {label} <Icon className={cn("size-4", warn ? "text-amber-600" : "text-brand-600")} />
            </dt>
            <dd className="mt-2 font-display text-[2.35rem] leading-none font-semibold tracking-[-0.025em] text-slate-950">
              {value}
            </dd>
            <dd className="mt-1.5 text-xs leading-snug text-slate-500">{hint}</dd>
          </div>
        ))}
      </dl>

      {/* Equipe agora + últimos 7 dias */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-lg border border-slate-300 bg-white">
          <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 bg-[#f7f4ee] px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="flex items-center gap-2 font-display text-[1.25rem] leading-none font-semibold text-slate-950">
                <Activity className="size-4 text-brand-600" /> Equipe agora
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                {activeTeam.length === 0
                  ? "Nenhum funcionário ativo."
                  : `${workingNow} trabalhando · ${onBreakNow} em intervalo · ${withoutPunch} sem marcação hoje`}
              </p>
            </div>
            <Link
              href="/admin/registros"
              className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-[0.08em] text-brand-700 uppercase hover:text-brand-900"
            >
              Registros <ArrowRight className="size-3.5" />
            </Link>
          </header>
          <div className="px-4 sm:px-5">
            {teamToday.length === 0 ? (
              <p className="my-5 rounded-md border border-dashed border-slate-300 px-4 py-8 text-center text-xs leading-relaxed text-slate-500">
                Compartilhe o código da empresa para os funcionários entrarem. Assim que registrarem o ponto, o status
                de cada um aparece aqui.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {teamToday.slice(0, 10).map((m) => (
                  <li key={m.userId} className="flex items-center gap-3 py-2.5">
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-md font-mono text-[10.5px] font-bold",
                        m.state === "working"
                          ? "bg-brand-400 text-slate-950"
                          : m.state === "break"
                            ? "bg-amber-500 text-white"
                            : "border border-slate-300 bg-[#f7f4ee] text-slate-600",
                      )}
                    >
                      {initials(m.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-950">{m.name}</p>
                      <p className="truncate font-mono text-[9.5px] tracking-[0.04em] text-slate-500 uppercase">
                        {ROLE_LABELS[m.role]}
                        {m.since
                          ? m.state === "working"
                            ? ` · desde ${formatClock(m.since, tz)}`
                            : ` · intervalo desde ${formatClock(m.since, tz)}`
                          : m.state === "done"
                            ? ` · ${m.punches} marcação(ões) hoje`
                            : " · sem marcação hoje"}
                      </p>
                    </div>
                    {m.state === "working" ? (
                      <Badge tone="success">
                        <span className="size-1.5 rounded-full bg-emerald-600" /> Trabalhando
                      </Badge>
                    ) : m.state === "break" ? (
                      <Badge tone="warning">
                        <span className="size-1.5 rounded-full bg-amber-600" /> Intervalo
                      </Badge>
                    ) : m.state === "done" ? (
                      <Badge tone="neutral">Fora</Badge>
                    ) : (
                      <Badge tone="neutral">Sem marcação</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {teamToday.length > 10 ? (
            <p className="border-t border-slate-200 px-5 py-2.5 text-[11px] text-slate-500">
              Mostrando 10 de {teamToday.length} pessoas ativas.
            </p>
          ) : null}
        </section>

        <section className="overflow-hidden rounded-lg border border-slate-300 bg-white">
          <header className="border-b border-slate-200 bg-[#f7f4ee] px-4 py-3.5 sm:px-5">
            <h2 className="flex items-center gap-2 font-display text-[1.25rem] leading-none font-semibold text-slate-950">
              <BarChart3 className="size-4 text-brand-600" /> Marcações nos últimos 7 dias
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              {weekTotal === 0
                ? "Nenhuma marcação registrada na última semana."
                : `${weekTotal} marcação(ões) no total · média de ${(weekTotal / 7).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por dia`}
            </p>
          </header>
          <div className="px-4 pt-4 pb-3 sm:px-5">
            <div
              className="flex h-40 items-end gap-2 border-b-2 border-slate-900 sm:gap-3"
              role="img"
              aria-label={`Marcações por dia nos últimos 7 dias: ${weekSeries.map((d) => `${formatDayMonth(d.key)}: ${d.count}`).join(", ")}`}
            >
              {weekSeries.map((d) => {
                const heightPct = d.count === 0 ? 0 : Math.max(8, Math.round((d.count / weekMax) * 100));
                return (
                  <div key={d.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                    <span
                      className={cn(
                        "font-mono text-[10px] font-bold tabular-nums",
                        d.count === 0 ? "text-slate-400" : d.isToday ? "text-brand-700" : "text-slate-700",
                      )}
                    >
                      {d.count}
                    </span>
                    <div className="flex h-full w-full max-w-9 items-end">
                      {d.count === 0 ? (
                        <div className="h-px w-full bg-slate-300" />
                      ) : (
                        <div
                          className={cn(
                            "w-full transition-all",
                            d.isToday ? "bg-brand-500" : "bg-slate-800/70 hover:bg-slate-900",
                          )}
                          style={{ height: `${heightPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex gap-2 pt-2 sm:gap-3">
              {weekSeries.map((d) => (
                <div key={d.key} className="flex min-w-0 flex-1 flex-col items-center">
                  <span
                    className={cn(
                      "font-mono text-[9px] font-semibold tracking-[0.04em] uppercase",
                      d.isToday ? "text-brand-700" : "text-slate-500",
                    )}
                  >
                    {formatWeekdayShort(d.key, tz).replace(".", "")}
                  </span>
                  <span className="text-[9px] leading-tight text-slate-400 tabular-nums">{formatDayMonth(d.key)}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 font-mono text-[9.5px] tracking-[0.05em] text-slate-500 uppercase">
              <span>Horário da empresa ({tz})</span>
              <Link
                href="/admin/relatorios"
                className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-[0.08em] text-brand-700 hover:text-brand-900"
              >
                Relatório do mês <ArrowRight className="size-3" />
              </Link>
            </div>
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="space-y-6">
          {/* Checklist */}
          {pendingChecklist.length > 0 ? (
            <section className="overflow-hidden rounded-lg border border-slate-300 border-l-[3px] border-l-brand-500 bg-white">
              <header className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="font-display text-[1.25rem] leading-none font-semibold text-slate-950">Primeiros passos</h2>
                <p className="mt-1.5 text-xs text-slate-500">
                  Complete a configuração para o ponto funcionar redondo.
                </p>
              </header>
              <ul className="divide-y divide-slate-100 px-5">
                {checklist.map((item, i) => (
                  <li key={item.title} className="flex items-start gap-3 py-3.5">
                    <span
                      className={cn(
                        "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold",
                        item.done
                          ? "bg-slate-900 text-brand-50"
                          : "border border-brand-500 bg-brand-50 text-brand-700",
                      )}
                    >
                      {item.done ? <Check className="size-3.5" strokeWidth={3.5} /> : String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-sm font-semibold",
                          item.done ? "text-slate-400 line-through" : "text-slate-950",
                        )}
                      >
                        {item.title}
                      </p>
                      {!item.done ? <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{item.text}</p> : null}
                    </div>
                    {!item.done ? (
                      <Link
                        href={item.href}
                        className="inline-flex shrink-0 items-center gap-1 self-center font-mono text-[10px] font-semibold tracking-[0.06em] text-brand-700 uppercase hover:text-brand-900"
                      >
                        {item.cta} <ArrowRight className="size-3.5" />
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Últimos registros */}
          <section className="overflow-hidden rounded-lg border border-slate-300 bg-white">
            <header className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5">
              <div>
                <h2 className="font-display text-[1.25rem] leading-none font-semibold text-slate-950">
                  Últimas marcações
                </h2>
                <p className="mt-1.5 text-xs text-slate-500">Os 8 registros mais recentes da empresa.</p>
              </div>
              <Link
                href="/admin/registros"
                className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-[0.08em] text-brand-700 uppercase hover:text-brand-900"
              >
                Ver todos <ArrowRight className="size-3.5" />
              </Link>
            </header>
            {recent.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-10 text-center">
                <FileClock className="size-7 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-700">Ainda não há marcações</p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                  Assim que o time registrar o ponto pelo celular, os registros aparecem aqui.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 px-4 sm:px-5">
                {recent.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-[#f7f4ee] font-mono text-[10.5px] font-bold text-slate-700">
                      {initials(r.employeeName)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-950">{r.employeeName}</p>
                      <p className="font-mono text-[9.5px] tracking-[0.04em] text-slate-500 uppercase">
                        {PUNCH_LABELS[r.type]} · {formatClock(r.recordedAt, tz)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        tone={
                          r.locationStatus === "dentro"
                            ? "success"
                            : r.locationStatus === "fora"
                              ? "warning"
                              : "neutral"
                        }
                      >
                        {LOCATION_STATUS_LABELS[r.locationStatus]}
                      </Badge>
                      {(r.flags ?? []).slice(0, 2).map((flag) => (
                        <Badge key={flag} tone="warning">
                          <CircleAlert className="size-3" /> {FLAG_LABELS[flag] ?? flag}
                        </Badge>
                      ))}
                      {(r.flags ?? []).length > 2 ? <Badge tone="warning">+{(r.flags ?? []).length - 2}</Badge> : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Coluna lateral */}
        <aside className="space-y-4">
          <section className="overflow-hidden rounded-lg border border-slate-300 border-t-[3px] border-t-brand-500 bg-white">
            <header className="border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <KeyRound className="size-4 text-brand-600" />
                <h2 className="font-display text-[1.2rem] leading-none font-semibold text-slate-950">
                  Código da empresa
                </h2>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Compartilhe com os funcionários para entrarem na equipe.
              </p>
            </header>
            <div className="px-5 py-4">
              <div className="flex items-center justify-center border border-slate-300 border-dashed bg-[#f7f4ee] px-3 py-3.5">
                <span className="font-mono text-2xl font-bold tracking-[0.3em] text-slate-950">
                  {ctx.organization.joinCode}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <CopyButton value={ctx.organization.joinCode} label="Copiar código" copiedLabel="Código copiado!" />
                <Link
                  href="/admin/funcionarios"
                  className="inline-flex h-9 items-center gap-1.5 px-3 text-sm font-semibold text-slate-700 transition hover:text-brand-700"
                >
                  Ver equipe <ArrowRight className="size-4" />
                </Link>
              </div>
              <p className="mt-3 border-t border-slate-200 pt-3 text-[11px] leading-relaxed text-slate-500">
                O funcionário cria a conta, escolhe “Tenho um código” e informa estes 8 caracteres. Em Configurações
                você pode gerar um novo código.
              </p>
            </div>
          </section>

          <section className="overflow-hidden rounded-lg border border-slate-300 bg-white">
            <header className="border-b border-slate-200 bg-[#f7f4ee] px-5 py-3">
              <h2 className="eyebrow text-slate-500">Atalhos</h2>
            </header>
            <nav className="p-1.5" aria-label="Atalhos de gestão">
              {[
                { href: "/admin/relatorios", label: "Relatórios e espelho de ponto", icon: BarChart3 },
                { href: "/admin/funcionarios", label: "Funcionários", icon: Users },
                { href: "/admin/locais", label: "Locais e cerca virtual", icon: MapPin },
                { href: "/admin/registros", label: "Registros e exportação", icon: FileClock },
                { href: "/admin/auditoria", label: "Auditoria", icon: Activity },
                { href: "/admin/configuracoes", label: "Configurações", icon: Clock3 },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-[#f7f4ee] hover:text-slate-950"
                >
                  <span className="flex items-center gap-2.5">
                    <item.icon className="size-4 text-brand-600" /> {item.label}
                  </span>
                  <ArrowRight className="size-4 text-slate-300" />
                </Link>
              ))}
            </nav>
          </section>
        </aside>
      </div>
    </div>
  );
}
