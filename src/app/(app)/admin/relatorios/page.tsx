import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  FileSpreadsheet,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form";
import { db } from "@/db";
import { memberships, timeRecords, workSites } from "@/db/app-schema";
import type { LocationStatus, MemberRole, PunchType } from "@/db/app-schema";
import { user } from "@/db/auth-schema";
import { FLAG_LABELS, LOCATION_STATUS_LABELS, PUNCH_LABELS, ROLE_LABELS } from "@/lib/constants";
import { requireManager } from "@/lib/session";
import {
  dateKeyInTz,
  formatClock,
  formatDateTimeFull,
  formatDayMonth,
  formatDuration,
  formatMonthLong,
  formatWeekdayShort,
  isValidMonthKey,
  monthDayKeys,
  monthKeyInTz,
  monthRangeUtc,
  shiftMonthKey,
  summarizeDay,
  type DaySummary,
} from "@/lib/time";
import { cn, initials } from "@/lib/utils";

export const metadata: Metadata = { title: "Relatórios" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

type RecordRow = {
  id: string;
  userId: string;
  type: PunchType;
  recordedAt: Date;
  locationStatus: LocationStatus;
  flags: string[] | null;
  siteName: string | null;
};

type DayRow = {
  dateKey: string;
  records: RecordRow[];
  summary: DaySummary;
  isToday: boolean;
};

type MemberSummary = {
  userId: string;
  name: string;
  email: string;
  role: MemberRole;
  active: boolean;
  position: string | null;
  department: string | null;
  employeeCode: string | null;
  /** Sede vinculada ao perfil (null = sem sede fixa). */
  siteName: string | null;
  days: DayRow[];
  workedMs: number;
  intervalMs: number;
  alertCount: number;
  issueDays: number;
};

function summarizeMember(
  records: RecordRow[],
  tz: string,
  now: Date,
  todayKey: string,
  base: Omit<MemberSummary, "days" | "workedMs" | "intervalMs" | "alertCount" | "issueDays">,
): MemberSummary {
  const byDay = new Map<string, RecordRow[]>();
  for (const r of records) {
    const key = dateKeyInTz(r.recordedAt, tz);
    const list = byDay.get(key);
    if (list) list.push(r);
    else byDay.set(key, [r]);
  }

  const days: DayRow[] = [...byDay.entries()]
    .map(([dateKey, dayRecords]) => {
      const isToday = dateKey === todayKey;
      return {
        dateKey,
        records: dayRecords,
        summary: summarizeDay(dayRecords, { now, countOpen: isToday }),
        isToday,
      };
    })
    .sort((a, b) => (a.dateKey < b.dateKey ? -1 : 1));

  let workedMs = 0;
  let intervalMs = 0;
  let alertCount = 0;
  let issueDays = 0;
  for (const day of days) {
    workedMs += day.summary.workedMs;
    intervalMs += day.summary.intervalMs;
    alertCount += day.records.reduce((n, r) => n + (r.flags?.length ?? 0), 0);
    if (day.summary.inconsistent || (!day.isToday && day.summary.openSince)) issueDays++;
  }

  return { ...base, days, workedMs, intervalMs, alertCount, issueDays };
}

export default async function RelatoriosPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireManager();
  const orgId = ctx.organization.id;
  const tz = ctx.organization.timezone;
  const now = new Date();
  const params = await searchParams;

  const currentMonth = monthKeyInTz(now, tz);
  const requestedMonth = firstParam(params.mes);
  const monthKey =
    requestedMonth && isValidMonthKey(requestedMonth) && requestedMonth <= currentMonth ? requestedMonth : currentMonth;
  const range = monthRangeUtc(tz, monthKey)!;
  const dayKeys = monthDayKeys(tz, monthKey);
  const firstDayKey = dayKeys[0]!;
  const lastDayKey = dayKeys.at(-1)!;
  const todayKey = dateKeyInTz(now, tz);

  const [team, monthRecords] = await Promise.all([
    db
      .select({
        userId: memberships.userId,
        name: user.name,
        email: user.email,
        role: memberships.role,
        active: memberships.active,
        position: memberships.position,
        department: memberships.department,
        employeeCode: memberships.employeeCode,
        siteName: workSites.name,
      })
      .from(memberships)
      .innerJoin(user, eq(memberships.userId, user.id))
      .leftJoin(workSites, eq(memberships.workSiteId, workSites.id))
      .where(eq(memberships.orgId, orgId)),
    db
      .select({
        id: timeRecords.id,
        userId: timeRecords.userId,
        type: timeRecords.type,
        recordedAt: timeRecords.recordedAt,
        locationStatus: timeRecords.locationStatus,
        flags: timeRecords.flags,
        siteName: workSites.name,
      })
      .from(timeRecords)
      .leftJoin(workSites, eq(timeRecords.workSiteId, workSites.id))
      .where(
        and(
          eq(timeRecords.orgId, orgId),
          gte(timeRecords.recordedAt, range.start),
          lt(timeRecords.recordedAt, range.end),
        ),
      )
      .orderBy(asc(timeRecords.recordedAt)),
  ]);

  const requestedEmployee = firstParam(params.funcionario);
  const teamByUser = new Map(team.map((m) => [m.userId, m]));
  const selectedMember = requestedEmployee ? (teamByUser.get(requestedEmployee) ?? null) : null;

  const recordsByUser = new Map<string, RecordRow[]>();
  for (const r of monthRecords) {
    const list = recordsByUser.get(r.userId);
    if (list) list.push(r);
    else recordsByUser.set(r.userId, [r]);
  }

  // Equipe: todos os ativos + quem saiu mas tem marcações no mês (histórico preservado).
  const summaries: MemberSummary[] = team
    .filter((m) => m.active || (recordsByUser.get(m.userId)?.length ?? 0) > 0)
    .map((m) =>
      summarizeMember(recordsByUser.get(m.userId) ?? [], tz, now, todayKey, {
        userId: m.userId,
        name: m.name,
        email: m.email,
        role: m.role,
        active: m.active,
        position: m.position,
        department: m.department,
        employeeCode: m.employeeCode,
        siteName: m.siteName,
      }),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const selectedSummary = selectedMember ? (summaries.find((s) => s.userId === selectedMember.userId) ?? null) : null;

  // Escopo dos totais: funcionário selecionado ou toda a equipe.
  const scope = selectedSummary ? [selectedSummary] : summaries;
  const totals = scope.reduce(
    (acc, s) => {
      acc.workedMs += s.workedMs;
      acc.intervalMs += s.intervalMs;
      acc.alertCount += s.alertCount;
      acc.issueDays += s.issueDays;
      acc.daysWorked += s.days.length;
      if (s.days.length > 0) acc.peopleWithRecords += 1;
      return acc;
    },
    { workedMs: 0, intervalMs: 0, alertCount: 0, issueDays: 0, daysWorked: 0, peopleWithRecords: 0 },
  );

  const monthLabel = formatMonthLong(monthKey, tz);
  const selectedUserId = selectedSummary?.userId ?? "";

  const reportHref = (month: string, userId: string) => {
    const p = new URLSearchParams({ mes: month });
    if (userId) p.set("funcionario", userId);
    return `/admin/relatorios?${p.toString()}`;
  };
  const exportHref = (userId: string) => {
    const p = new URLSearchParams({ from: firstDayKey, to: lastDayKey });
    if (userId) p.set("funcionario", userId);
    return `/api/admin/registros/export?${p.toString()}`;
  };
  const prevHref = reportHref(shiftMonthKey(monthKey, -1), selectedUserId);
  const nextHref = reportHref(shiftMonthKey(monthKey, 1), selectedUserId);
  const canGoNext = monthKey < currentMonth;
  const hasAttention = totals.alertCount + totals.issueDays > 0;

  const summaryCards = [
    {
      label: "Horas trabalhadas",
      icon: Clock3,
      value: formatDuration(totals.workedMs),
      hint: selectedSummary ? `Em ${monthLabel}` : `Soma de ${totals.peopleWithRecords} pessoa(s) com marcação`,
      warn: false,
    },
    {
      label: "Dias com marcação",
      icon: FileSpreadsheet,
      value: String(totals.daysWorked),
      hint: selectedSummary ? "Dias em que houve ao menos uma marcação" : "Somados entre os funcionários",
      warn: false,
    },
    {
      label: "Intervalos",
      icon: UserRound,
      value: formatDuration(totals.intervalMs),
      hint: "Total de pausas registradas",
      warn: false,
    },
    {
      label: "Pontos de atenção",
      icon: TriangleAlert,
      value: String(totals.alertCount + totals.issueDays),
      hint: hasAttention
        ? [
            totals.alertCount > 0 ? `${totals.alertCount} alerta(s)` : null,
            totals.issueDays > 0 ? `${totals.issueDays} dia(s) fora de sequência ou sem saída` : null,
          ]
            .filter(Boolean)
            .join(" · ")
        : "Nenhum alerta no período",
      warn: hasAttention,
    },
  ];

  return (
    <div className="space-y-6">
      <header className="print:hidden">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-[0.1em] text-slate-500 uppercase transition hover:text-brand-700"
        >
          <ArrowLeft className="size-3.5" /> Gestão
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4 border-b border-slate-300 pb-5">
          <div>
            <p className="eyebrow text-brand-700">Fechamento do mês</p>
            <h1 className="mt-2 font-display text-[2.1rem] leading-none font-semibold tracking-[-0.025em] text-slate-950 sm:text-[2.75rem]">
              Relatórios e espelho de ponto
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
              Feche o mês com os números de cada funcionário: dias trabalhados, horas, intervalos e alertas. Abra o
              espelho de uma pessoa para ver dia a dia, imprimir ou salvar em PDF, ou exporte o CSV para a folha.
            </p>
          </div>
          <PrintButton label="Imprimir / PDF" />
        </div>
      </header>

      {/* Cabeçalho de impressão */}
      <div className="hidden print:block">
        <p className="text-xs text-slate-500">{ctx.organization.name}</p>
        <h1 className="mt-1 font-display text-xl font-semibold text-slate-950 first-letter:uppercase">
          {selectedSummary
            ? `Espelho de ponto · ${selectedSummary.name} · ${monthLabel}`
            : `Relatório de ponto · ${monthLabel}`}
        </h1>
        <p className="mt-1 text-xs text-slate-500">Emitido em {formatDateTimeFull(now, tz)} · horários do servidor</p>
      </div>

      {/* Filtros */}
      <section className="overflow-hidden rounded-lg border border-slate-300 bg-white print:hidden">
        <header className="flex items-center gap-2 border-b border-slate-200 bg-[#f7f4ee] px-4 py-3 sm:px-5">
          <FileSpreadsheet className="size-4 text-brand-600" />
          <h2 className="eyebrow text-slate-600">Período e funcionário</h2>
        </header>
        <div className="p-4 sm:p-5">
          <form
            method="get"
            action="/admin/relatorios"
            className="grid gap-3 sm:grid-cols-[minmax(0,190px)_minmax(0,1fr)_auto] sm:items-end"
          >
            <div>
              <Label htmlFor="mes">Mês</Label>
              <Input id="mes" name="mes" type="month" defaultValue={monthKey} max={currentMonth} required />
            </div>
            <div>
              <Label htmlFor="funcionario">Funcionário</Label>
              <Select id="funcionario" name="funcionario" defaultValue={selectedUserId}>
                <option value="">Todos os funcionários (resumo)</option>
                {team
                  .filter((m) => m.active || (recordsByUser.get(m.userId)?.length ?? 0) > 0)
                  .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
                  .map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name}
                      {m.active ? "" : " (desativado)"}
                    </option>
                  ))}
              </Select>
            </div>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1 sm:flex-none">
                Gerar relatório
              </Button>
              <Link
                href="/admin/relatorios"
                className="inline-flex h-11 items-center justify-center rounded-lg px-3.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
              >
                Limpar
              </Link>
            </div>
          </form>
        </div>
      </section>

      {/* Navegação de mês */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 print:hidden">
        <Link
          href={prevHref}
          className="inline-flex h-10 items-center gap-1 rounded-md px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
        >
          <ChevronLeft className="size-4" /> Mês anterior
        </Link>
        <div className="flex items-center gap-2 text-center">
          <BarChart3 className="size-4 text-brand-600" />
          <span className="font-display text-[17px] font-semibold text-slate-950 first-letter:uppercase">
            {monthLabel}
          </span>
          {monthKey === currentMonth ? <Badge tone="brand">Mês atual</Badge> : null}
        </div>
        {canGoNext ? (
          <Link
            href={nextHref}
            className="inline-flex h-10 items-center gap-1 rounded-md px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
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

      {/* Resumo do escopo */}
      <dl
        className={cn(
          "grid overflow-hidden rounded-lg border border-slate-300 bg-slate-300 sm:grid-cols-2 sm:gap-px xl:grid-cols-4",
          selectedSummary ? "print:hidden" : "print:grid",
        )}
      >
        {summaryCards.map(({ label, icon: Icon, value, hint, warn }, i) => (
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
            <dd className="mt-2 font-display text-[2rem] leading-none font-semibold tracking-[-0.02em] text-slate-950">
              {value}
            </dd>
            <dd className="mt-1.5 text-xs leading-snug text-slate-500">{hint}</dd>
          </div>
        ))}
      </dl>

      {/* Espelho do funcionário selecionado */}
      {selectedSummary ? (
        <section className="print-flat overflow-hidden rounded-lg border border-slate-300 bg-white">
          <header className="flex flex-row flex-wrap items-start justify-between gap-3 border-b border-slate-300 bg-[#f7f4ee] px-4 py-4 sm:px-5">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-slate-900 bg-slate-900 font-mono text-[13px] font-bold text-brand-50">
                {initials(selectedSummary.name)}
              </span>
              <div className="min-w-0">
                <p className="eyebrow text-brand-700">Espelho de ponto</p>
                <h2 className="mt-0.5 font-display text-[1.4rem] leading-tight font-semibold tracking-[-0.01em] text-slate-950 first-letter:uppercase">
                  {monthLabel}
                </h2>
                <p className="mt-1 text-sm font-semibold text-slate-900">{selectedSummary.name}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <Badge tone={selectedSummary.role === "employee" ? "neutral" : "brand"}>
                    {ROLE_LABELS[selectedSummary.role]}
                  </Badge>
                  {!selectedSummary.active ? <Badge tone="neutral">Desativado</Badge> : null}
                  {selectedSummary.position ? <span>{selectedSummary.position}</span> : null}
                  {selectedSummary.department ? <span>· {selectedSummary.department}</span> : null}
                  {selectedSummary.siteName ? <span>· Sede {selectedSummary.siteName}</span> : null}
                  {selectedSummary.employeeCode ? <span>· Matrícula {selectedSummary.employeeCode}</span> : null}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 print:hidden">
              <a
                href={exportHref(selectedSummary.userId)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 text-xs font-semibold text-brand-50 transition hover:bg-slate-800"
              >
                <Download className="size-3.5" /> Exportar CSV
              </a>
              <Link
                href={reportHref(monthKey, "")}
                className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-slate-600 transition hover:bg-white hover:text-slate-950"
              >
                Ver todos <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-300 bg-white font-mono text-[9.5px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
                  <th className="px-4 py-2.5">Dia</th>
                  <th className="px-4 py-2.5">Marcações</th>
                  <th className="px-4 py-2.5 text-right">Trabalhado</th>
                  <th className="px-4 py-2.5 text-right">Intervalo</th>
                  <th className="px-4 py-2.5">Observações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dayKeys.map((dateKey) => {
                  const day = selectedSummary.days.find((d) => d.dateKey === dateKey);
                  if (!day) {
                    return (
                      <tr key={dateKey} className="text-slate-400">
                        <td className="px-4 py-2 whitespace-nowrap">
                          <span className="font-mono text-[11px] tabular-nums">{formatDayMonth(dateKey)}</span>
                          <span className="ml-2 text-[11px] capitalize">{formatWeekdayShort(dateKey, tz)}</span>
                        </td>
                        <td className="px-4 py-2 text-[11px]" colSpan={4}>
                          Sem marcação
                        </td>
                      </tr>
                    );
                  }
                  const pendingOut = !day.isToday && day.summary.openSince;
                  const dayFlags = [...new Set(day.records.flatMap((r) => r.flags ?? []))];
                  return (
                    <tr key={dateKey} className={cn("align-top", day.isToday && "bg-brand-50/50")}>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                          {formatDayMonth(dateKey)}
                        </span>
                        <span className="ml-2 text-xs text-slate-500 capitalize">
                          {formatWeekdayShort(dateKey, tz)}
                        </span>
                        {day.isToday ? (
                          <span className="ml-1.5 font-mono text-[9px] font-bold tracking-[0.1em] text-brand-700 uppercase">
                            Hoje
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex max-w-md flex-wrap gap-1.5">
                          {day.records.map((r) => (
                            <span
                              key={r.id}
                              className="inline-flex items-center gap-1 border border-slate-300 bg-[#f7f4ee] px-1.5 py-0.5 text-[10.5px] text-slate-700"
                              title={`${PUNCH_LABELS[r.type]} · ${LOCATION_STATUS_LABELS[r.locationStatus]}${r.siteName ? ` · ${r.siteName}` : ""}`}
                            >
                              <span className="font-mono font-bold text-slate-950 tabular-nums">
                                {formatClock(r.recordedAt, tz)}
                              </span>
                              <span className="text-slate-500">{PUNCH_LABELS[r.type]}</span>
                              {r.locationStatus === "fora" ? (
                                <TriangleAlert className="size-3 text-amber-600" />
                              ) : null}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-bold whitespace-nowrap text-slate-950 tabular-nums">
                        {formatDuration(day.summary.workedMs)}
                        {day.summary.openSince ? (
                          <span className="text-brand-700">{day.isToday ? " (aberto)" : ""}</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs whitespace-nowrap text-slate-600 tabular-nums">
                        {day.summary.intervalMs > 0 ? formatDuration(day.summary.intervalMs) : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {pendingOut ? <Badge tone="warning">Sem saída</Badge> : null}
                          {day.summary.inconsistent ? <Badge tone="warning">Sequência irregular</Badge> : null}
                          {dayFlags.map((flag) => (
                            <Badge key={flag} tone="warning">
                              {FLAG_LABELS[flag] ?? flag}
                            </Badge>
                          ))}
                          {!pendingOut && !day.summary.inconsistent && dayFlags.length === 0 ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-900 bg-[#f7f4ee] font-semibold text-slate-950">
                  <td className="px-4 py-3 font-mono text-[10px] tracking-[0.1em] text-slate-600 uppercase">
                    Total · {selectedSummary.days.length} dia(s)
                  </td>
                  <td className="px-4 py-3 font-mono text-[10px] text-slate-600">
                    {selectedSummary.days.reduce((n, d) => n + d.records.length, 0)} marcação(ões)
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {formatDuration(selectedSummary.workedMs)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {formatDuration(selectedSummary.intervalMs)}
                  </td>
                  <td className="px-4 py-3 text-xs font-normal text-slate-600">
                    {selectedSummary.alertCount + selectedSummary.issueDays > 0
                      ? `${selectedSummary.alertCount} alerta(s) · ${selectedSummary.issueDays} dia(s) a revisar`
                      : "Sem pendências"}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      ) : null}

      {/* Resumo por funcionário */}
      <section className={cn("overflow-hidden rounded-lg border border-slate-300 bg-white", selectedSummary && "print:hidden")}>
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 bg-[#f7f4ee] px-4 py-4 sm:px-5">
          <div>
            <p className="eyebrow text-brand-700">{selectedSummary ? "Equipe no mês" : "Resumo do mês"}</p>
            <h2 className="mt-1 font-display text-[1.45rem] leading-none font-semibold tracking-[-0.01em] text-slate-950">
              {selectedSummary ? "Equipe no mês" : "Resumo por funcionário"}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              {summaries.length === 0
                ? "Nenhum funcionário ativo na empresa."
                : selectedSummary
                  ? "Clique em outro nome para abrir o espelho dele."
                  : "Clique em “Abrir espelho” para ver o dia a dia de uma pessoa."}
            </p>
          </div>
          {!selectedSummary && summaries.length > 0 ? (
            <a
              href={exportHref("")}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 text-xs font-semibold text-brand-50 transition hover:bg-slate-800"
            >
              <Download className="size-3.5" /> Exportar todos (CSV)
            </a>
          ) : null}
        </header>
        {summaries.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-300 bg-white font-mono text-[9.5px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
                  <th className="px-4 py-2.5">Funcionário</th>
                  <th className="px-4 py-2.5 text-right">Dias</th>
                  <th className="px-4 py-2.5 text-right">Trabalhado</th>
                  <th className="px-4 py-2.5 text-right">Intervalos</th>
                  <th className="px-4 py-2.5">Pontos de atenção</th>
                  <th className="px-4 py-2.5 text-right print:hidden">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {summaries.map((s) => (
                  <tr
                    key={s.userId}
                    className={cn(
                      "transition hover:bg-[#f7f4ee]/70",
                      s.userId === selectedUserId && "bg-brand-50/50",
                    )}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-[#f7f4ee] font-mono text-[10px] font-bold text-slate-700">
                          {initials(s.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-950">
                            {s.name}
                            {!s.active ? (
                              <span className="ml-1.5 text-[11px] font-normal text-slate-400">(desativado)</span>
                            ) : null}
                          </p>
                          <p className="truncate font-mono text-[9.5px] tracking-[0.03em] text-slate-500 uppercase">
                            {[
                              s.position,
                              s.department,
                              s.siteName ? `Sede ${s.siteName}` : null,
                              s.employeeCode ? `Mat. ${s.employeeCode}` : null,
                            ]
                              .filter(Boolean)
                              .join(" · ") || ROLE_LABELS[s.role]}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {s.days.length}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-bold whitespace-nowrap text-slate-950 tabular-nums">
                      {formatDuration(s.workedMs)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs whitespace-nowrap text-slate-600 tabular-nums">
                      {formatDuration(s.intervalMs)}
                    </td>
                    <td className="px-4 py-2.5">
                      {s.alertCount + s.issueDays === 0 ? (
                        <Badge tone="success">Em dia</Badge>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {s.alertCount > 0 ? <Badge tone="warning">{s.alertCount} alerta(s)</Badge> : null}
                          {s.issueDays > 0 ? <Badge tone="warning">{s.issueDays} dia(s) a revisar</Badge> : null}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right print:hidden">
                      <div className="flex justify-end gap-1">
                        <Link
                          href={reportHref(monthKey, s.userId)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-900 bg-white px-2.5 text-[11px] font-semibold text-slate-950 transition hover:bg-slate-900 hover:text-brand-50"
                        >
                          Abrir espelho <ArrowRight className="size-3" />
                        </Link>
                        <a
                          href={exportHref(s.userId)}
                          className="inline-flex size-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-950"
                          aria-label={`Exportar CSV de ${s.name}`}
                          title="Exportar CSV deste funcionário"
                        >
                          <Download className="size-3.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center px-4 py-12 text-center">
            <UserRound className="size-7 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">Nenhum funcionário para mostrar</p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
              Convide a equipe com o código da empresa e os funcionários aparecerão aqui.
            </p>
          </div>
        )}
        <p className="border-t border-slate-200 px-4 py-3 text-[11px] leading-relaxed text-slate-500">
          O dia de trabalho considera o fuso da empresa ({tz}) e o horário de cada marcação é sempre o do servidor. Dias
          em aberto (sem saída) aparecem como ponto de atenção; hoje é contado até o momento da emissão.
        </p>
      </section>

      <p className="border-l-2 border-slate-300 pl-3 text-xs leading-relaxed text-slate-500 print:hidden">
        Precisa do detalhamento de cada marcação (local, distância, precisão do GPS, alertas)? Use a página{" "}
        <Link href="/admin/registros" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
          Registros
        </Link>
        . Para saber quem alterou configurações, locais ou a equipe, veja{" "}
        <Link href="/admin/auditoria" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
          Auditoria
        </Link>
        .
      </p>
    </div>
  );
}
