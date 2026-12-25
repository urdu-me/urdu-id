import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, History, TriangleAlert } from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { timeRecords } from "@/db/app-schema";
import type { PunchType } from "@/db/app-schema";
import { FLAG_LABELS, LOCATION_STATUS_LABELS, PUNCH_LABELS } from "@/lib/constants";
import { requireMember } from "@/lib/session";
import {
  dateKeyInTz,
  formatClock,
  formatDateLong,
  formatDuration,
  formatMonthLong,
  isValidMonthKey,
  monthKeyInTz,
  monthRangeUtc,
  shiftMonthKey,
  summarizeDay,
} from "@/lib/time";

export const metadata: Metadata = { title: "Meu histórico" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type RecordRow = {
  id: string;
  type: PunchType;
  recordedAt: Date;
  locationStatus: "dentro" | "fora" | "sem_localizacao" | "sem_local_cadastrado";
  flags: string[] | null;
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function HistoricoPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireMember();
  const tz = ctx.organization.timezone;
  const now = new Date();
  const params = await searchParams;

  const currentMonth = monthKeyInTz(now, tz);
  const requested = firstParam(params.mes);
  const monthKey =
    requested && isValidMonthKey(requested) && requested <= currentMonth ? requested : currentMonth;
  const range = monthRangeUtc(tz, monthKey)!;

  const rows = await db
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
        eq(timeRecords.orgId, ctx.organization.id),
        eq(timeRecords.userId, ctx.userId),
        gte(timeRecords.recordedAt, range.start),
        lt(timeRecords.recordedAt, range.end),
      ),
    )
    .orderBy(asc(timeRecords.recordedAt));

  // Agrupa por dia local.
  const byDay = new Map<string, RecordRow[]>();
  for (const row of rows) {
    const key = dateKeyInTz(row.recordedAt, tz);
    const list = byDay.get(key);
    if (list) list.push(row);
    else byDay.set(key, [row]);
  }

  const todayKey = dateKeyInTz(now, tz);
  const isCurrentMonth = monthKey === currentMonth;
  const days = [...byDay.entries()]
    .map(([dateKey, records]) => {
      const isToday = dateKey === todayKey;
      const summary = summarizeDay(records, { now, countOpen: isToday });
      return { dateKey, records, summary, isToday };
    })
    .sort((a, b) => (a.dateKey < b.dateKey ? 1 : -1));

  const totals = days.reduce(
    (acc, day) => {
      acc.workedMs += day.summary.workedMs;
      acc.intervalMs += day.summary.intervalMs;
      acc.flags += day.records.reduce((n, r) => n + (r.flags?.length ?? 0), 0);
      acc.inconsistentDays += day.summary.inconsistent ? 1 : 0;
      return acc;
    },
    { workedMs: 0, intervalMs: 0, flags: 0, inconsistentDays: 0 },
  );
  const pastOpenDays = days.filter((d) => !d.isToday && d.summary.openSince).length;
  const todaySummary = summarizeDay(byDay.get(todayKey) ?? [], { now, countOpen: true });

  const prevHref = `/historico?mes=${shiftMonthKey(monthKey, -1)}`;
  const nextHref = `/historico?mes=${shiftMonthKey(monthKey, 1)}`;
  const canGoNext = monthKey < currentMonth;
  const monthTitle = formatMonthLong(monthKey, tz);

  const stats = [
    {
      label: "Hoje (em aberto)",
      icon: Clock3,
      value: formatDuration(todaySummary.workedMs),
      hint: todaySummary.openSince
        ? `Trabalhando desde ${formatClock(todaySummary.openSince, tz)}`
        : todaySummary.onBreakSince
          ? `Em intervalo desde ${formatClock(todaySummary.onBreakSince, tz)}`
          : "Fora do expediente",
    },
    {
      label: "Trabalhadas no mês",
      icon: Clock3,
      value: formatDuration(totals.workedMs),
      hint: `${days.length} dia(s) com marcação`,
    },
    {
      label: "Intervalos no mês",
      icon: History,
      value: formatDuration(totals.intervalMs),
      hint: "Total de pausas registradas",
    },
    {
      label: "Pontos de atenção",
      icon: TriangleAlert,
      value: String(totals.flags + totals.inconsistentDays + pastOpenDays),
      hint:
        totals.flags + totals.inconsistentDays + pastOpenDays === 0
          ? "Nenhum alerta no mês"
          : [
              totals.flags > 0 ? `${totals.flags} alerta(s)` : null,
              totals.inconsistentDays > 0 ? `${totals.inconsistentDays} dia(s) fora de sequência` : null,
              pastOpenDays > 0 ? `${pastOpenDays} dia(s) sem saída` : null,
            ]
              .filter(Boolean)
              .join(" · "),
    },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-300 pb-5">
        <div>
          <p className="eyebrow text-brand-700">Meu ponto</p>
          <h1 className="mt-2 font-display text-[2.35rem] leading-none font-semibold tracking-[-0.025em] text-slate-950 sm:text-[3rem]">
            Meu histórico
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
            Espelho de ponto do mês: suas marcações agrupadas por dia, com as horas calculadas pelo sistema. O
            horário de cada registro é sempre o do servidor.
          </p>
        </div>
        <PrintButton label="Imprimir espelho" />
      </header>

      {/* Navegação de mês */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 print:hidden">
        <Link
          href={prevHref}
          className="inline-flex h-10 items-center gap-1 rounded-md px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
          aria-label="Mês anterior"
        >
          <ChevronLeft className="size-4" /> Mês anterior
        </Link>
        <div className="flex items-center gap-2 text-center">
          <CalendarDays className="size-4 text-brand-600" />
          <span className="font-display text-[17px] font-semibold text-slate-950 first-letter:uppercase">
            {monthTitle}
          </span>
          {isCurrentMonth ? <Badge tone="brand">Mês atual</Badge> : null}
        </div>
        {canGoNext ? (
          <Link
            href={nextHref}
            className="inline-flex h-10 items-center gap-1 rounded-md px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
            aria-label="Próximo mês"
          >
            Próximo mês <ChevronRight className="size-4" />
          </Link>
        ) : (
          <span
            className="inline-flex h-10 items-center gap-1 px-3 text-sm font-medium text-slate-300"
            aria-disabled="true"
          >
            Próximo mês <ChevronRight className="size-4" />
          </span>
        )}
      </div>

      {/* Cabeçalho de impressão */}
      <div className="hidden text-xs text-slate-500 print:block">
        {ctx.organization.name} · {ctx.userName} · {ctx.userEmail}
      </div>

      {/* Resumo do mês */}
      <dl className="grid overflow-hidden rounded-lg border border-slate-300 bg-slate-300 sm:grid-cols-2 sm:gap-px xl:grid-cols-4">
        {stats.map(({ label, icon: Icon, value, hint }, i) => (
          <div
            key={label}
            className={`bg-white px-5 py-4 ${i > 0 ? "border-t border-slate-300 sm:border-t-0" : ""} ${i > 1 ? "xl:border-l xl:border-slate-300" : ""}`}
          >
            <dt className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
              <Icon className="size-3.5 text-brand-600" /> {label}
            </dt>
            <dd className="mt-2 font-display text-[2rem] leading-none font-semibold tracking-[-0.02em] text-slate-950">
              {value}
            </dd>
            <dd className="mt-1.5 text-xs leading-snug text-slate-500">{hint}</dd>
          </div>
        ))}
      </dl>

      {/* Lista por dia */}
      {days.length === 0 ? (
        <div className="rounded-lg border border-slate-300 border-t-2 border-t-slate-900 bg-white px-6 py-14 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-lg border border-dashed border-slate-300 text-slate-400">
            <History className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-[1.4rem] leading-tight font-semibold text-slate-950 first-letter:uppercase">
            Nenhuma marcação em {monthTitle}
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
            {isCurrentMonth
              ? "Quando você registrar o ponto, cada dia aparecerá aqui com os horários e o total de horas."
              : "Escolha outro mês na navegação acima para consultar as marcações."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {days.map((day) => {
            const pendingOut = !day.isToday && day.summary.openSince;
            const hasIssue =
              day.summary.inconsistent || pendingOut || day.records.some((r) => (r.flags ?? []).length > 0);
            return (
              <article
                key={day.dateKey}
                className={`print-flat overflow-hidden rounded-lg border border-slate-300 bg-white ${
                  hasIssue ? "border-l-[3px] border-l-amber-500" : ""
                }`}
              >
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#f7f4ee] px-4 py-3 sm:px-5">
                  <div>
                    <h2 className="font-display text-[1.2rem] leading-tight font-semibold tracking-[-0.01em] text-slate-950 first-letter:uppercase">
                      {day.isToday ? "Hoje · " : ""}
                      {formatDateLong(day.dateKey, tz)}
                    </h2>
                    <p className="mt-0.5 font-mono text-[9.5px] tracking-[0.06em] text-slate-500 uppercase">
                      {day.records.length} marcação(ões) ·{" "}
                      {day.summary.inconsistent
                        ? "sequência fora do padrão"
                        : pendingOut
                          ? "sem saída registrada"
                          : day.summary.openSince
                            ? "jornada em aberto"
                            : "sequência normal"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="brand">
                      <Clock3 className="size-3" /> {formatDuration(day.summary.workedMs)}
                      {day.summary.openSince && day.isToday ? " (em aberto)" : ""}
                    </Badge>
                    {day.summary.intervalMs > 0 ? (
                      <Badge tone="neutral">Intervalo {formatDuration(day.summary.intervalMs)}</Badge>
                    ) : null}
                    {pendingOut ? (
                      <Badge tone="warning">
                        <TriangleAlert className="size-3" /> Sem saída
                      </Badge>
                    ) : null}
                    {day.summary.inconsistent ? (
                      <Badge tone="warning">
                        <TriangleAlert className="size-3" /> Verificar sequência
                      </Badge>
                    ) : null}
                  </div>
                </header>
                <ol className="divide-y divide-slate-100 px-4 sm:px-5">
                  {day.records.map((record) => (
                    <li
                      key={record.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-2.5"
                    >
                      <div className="flex items-baseline gap-3">
                        <span className="w-14 font-mono text-sm font-bold text-slate-950 tabular-nums">
                          {formatClock(record.recordedAt, tz)}
                        </span>
                        <span className="text-sm font-medium text-slate-700">{PUNCH_LABELS[record.type]}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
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
                    </li>
                  ))}
                </ol>
              </article>
            );
          })}
        </div>
      )}

      <p className="border-t border-slate-300 pt-4 text-xs leading-relaxed text-slate-500">
        Precisa dos registros em planilha ou de um período diferente? Peça ao gestor da sua empresa para exportar o
        relatório na área de gestão.
      </p>
    </div>
  );
}
