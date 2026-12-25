import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { ArrowLeft, Download, Filter, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form";
import { db } from "@/db";
import { memberships, timeRecords, workSites } from "@/db/app-schema";
import { user } from "@/db/auth-schema";
import { FLAG_LABELS, LOCATION_STATUS_LABELS, PUNCH_LABELS } from "@/lib/constants";
import { requireManager } from "@/lib/session";
import { dateKeyInTz, dayRangeUtcFromKey, formatClock, formatDateShort } from "@/lib/time";

export const metadata: Metadata = { title: "Registros" };
export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Id do usuário no Better Auth (alfanumérico), não o id (UUID) do vínculo. */
const USER_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_ROWS = 2000;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function RegistrosPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireManager();
  const orgId = ctx.organization.id;
  const tz = ctx.organization.timezone;
  const params = await searchParams;

  const todayKey = dateKeyInTz(new Date(), tz);
  const monthStartKey = `${todayKey.slice(0, 7)}-01`;

  const rawFrom = firstParam(params.from);
  const rawTo = firstParam(params.to);
  const rawEmployee = firstParam(params.funcionario);

  const fromKey = rawFrom && DATE_RE.test(rawFrom) ? rawFrom : monthStartKey;
  const toKey = rawTo && DATE_RE.test(rawTo) ? rawTo : todayKey;
  const employeeId = rawEmployee && USER_ID_RE.test(rawEmployee) ? rawEmployee : "";

  const fromRange = dayRangeUtcFromKey(tz, fromKey);
  const toRange = dayRangeUtcFromKey(tz, toKey);
  const rangeValid = Boolean(fromRange && toRange && fromRange.start <= toRange.start);

  const [team, records, sites] = await Promise.all([
    db
      .select({ userId: memberships.userId, name: user.name, active: memberships.active })
      .from(memberships)
      .innerJoin(user, eq(memberships.userId, user.id))
      .where(eq(memberships.orgId, orgId)),
    rangeValid
      ? db
          .select({
            id: timeRecords.id,
            type: timeRecords.type,
            recordedAt: timeRecords.recordedAt,
            locationStatus: timeRecords.locationStatus,
            distanceMeters: timeRecords.distanceMeters,
            faceScore: timeRecords.faceScore,
            flags: timeRecords.flags,
            employeeName: user.name,
            siteName: workSites.name,
          })
          .from(timeRecords)
          .innerJoin(user, eq(timeRecords.userId, user.id))
          .leftJoin(workSites, eq(timeRecords.workSiteId, workSites.id))
          .where(
            and(
              eq(timeRecords.orgId, orgId),
              gte(timeRecords.recordedAt, fromRange!.start),
              lt(timeRecords.recordedAt, toRange!.end),
              ...(employeeId ? [eq(timeRecords.userId, employeeId)] : []),
            ),
          )
          .orderBy(asc(timeRecords.recordedAt))
          .limit(MAX_ROWS)
      : Promise.resolve([]),
    db.select({ id: workSites.id }).from(workSites).where(eq(workSites.orgId, orgId)),
  ]);

  const teamSorted = [...team].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const flagged = records.filter((r) => (r.flags ?? []).length > 0);
  const peopleWithRecords = new Set(records.map((r) => r.employeeName)).size;

  const exportParams = new URLSearchParams({ from: fromKey, to: toKey });
  if (employeeId) exportParams.set("funcionario", employeeId);
  const exportHref = `/api/admin/registros/export?${exportParams.toString()}`;

  return (
    <div className="space-y-6">
      <header>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-[0.1em] text-slate-500 uppercase transition hover:text-brand-700"
        >
          <ArrowLeft className="size-3.5" /> Gestão
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3 border-b border-slate-300 pb-5">
          <div>
            <p className="eyebrow text-brand-700">Livro de ponto</p>
            <h1 className="mt-2 font-display text-[2.1rem] leading-none font-semibold tracking-[-0.025em] text-slate-950 sm:text-[2.75rem]">
              Registros de ponto
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
              Consulte as marcações por período e funcionário, revise os alertas e exporte o CSV para conferir com a
              folha. O horário é sempre o do servidor; o alerta de relógio indica que o celular estava com a hora
              alterada.
            </p>
          </div>
        </div>
      </header>

      {/* Filtros */}
      <section className="overflow-hidden rounded-lg border border-slate-300 bg-white">
        <header className="flex items-center gap-2 border-b border-slate-200 bg-[#f7f4ee] px-4 py-3 sm:px-5">
          <Filter className="size-4 text-brand-600" />
          <h2 className="eyebrow text-slate-600">Filtros do período</h2>
        </header>
        <div className="p-4 sm:p-5">
          <form
            method="get"
            action="/admin/registros"
            className="grid gap-3 sm:grid-cols-[1fr_1fr_1.3fr_auto] sm:items-end"
          >
            <div>
              <Label htmlFor="from">Data inicial</Label>
              <Input id="from" name="from" type="date" defaultValue={fromKey} max={todayKey} required />
            </div>
            <div>
              <Label htmlFor="to">Data final</Label>
              <Input id="to" name="to" type="date" defaultValue={toKey} max={todayKey} required />
            </div>
            <div>
              <Label htmlFor="funcionario">Funcionário</Label>
              <Select id="funcionario" name="funcionario" defaultValue={employeeId}>
                <option value="">Todos os funcionários</option>
                {teamSorted.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                    {m.active ? "" : " (desativado)"}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1 sm:flex-none">
                Filtrar
              </Button>
              <Link
                href="/admin/registros"
                className="inline-flex h-11 items-center justify-center rounded-lg px-3.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
              >
                Limpar
              </Link>
            </div>
          </form>
        </div>
      </section>

      {!rangeValid ? (
        <div className="border-l-[3px] border-red-700 bg-red-50 px-4 py-3 text-sm text-red-900">
          A data final deve ser igual ou posterior à data inicial. Ajuste o período e clique em Filtrar.
        </div>
      ) : (
        <>
          {/* Resumo + exportação */}
          <div className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
              <span>
                <strong className="font-display text-[1.45rem] leading-none font-semibold text-slate-950">
                  {records.length}
                </strong>{" "}
                <span className="text-xs">marcação(ões)</span>
              </span>
              <span className="font-mono text-[10px] tracking-[0.05em] text-slate-500 uppercase">
                {formatDateShort(fromRange!.start, tz)} a {formatDateShort(toRange!.start, tz)}
              </span>
              <span className="font-mono text-[10px] tracking-[0.05em] text-slate-500 uppercase">
                {peopleWithRecords} pessoa(s)
              </span>
              {flagged.length > 0 ? (
                <Badge tone="warning">
                  <TriangleAlert className="size-3" /> {flagged.length} com alerta
                </Badge>
              ) : (
                <Badge tone="success">Nenhum alerta no período</Badge>
              )}
            </div>
            <a
              href={exportHref}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-brand-50 shadow-[3px_3px_0_#d96b43] transition hover:bg-slate-800 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
            >
              <Download className="size-4" /> Exportar CSV
            </a>
          </div>

          {/* Tabela */}
          <section className="overflow-hidden rounded-lg border border-slate-300 bg-white">
            {records.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-14 text-center">
                <span className="flex size-12 items-center justify-center rounded-lg border border-dashed border-slate-300 text-slate-400">
                  <Filter className="size-6" />
                </span>
                <h2 className="mt-4 font-display text-[1.35rem] leading-tight font-semibold text-slate-950">
                  Nenhum registro no período
                </h2>
                <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
                  Ajuste as datas ou o funcionário selecionado. Se o período é atual, ainda não houve marcações.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b-2 border-slate-900 bg-[#f7f4ee] font-mono text-[9.5px] font-semibold tracking-[0.12em] text-slate-600 uppercase">
                      <th className="px-4 py-3">Data</th>
                      <th className="px-4 py-3">Hora</th>
                      <th className="px-4 py-3">Funcionário</th>
                      <th className="px-4 py-3">Tipo</th>
                      <th className="px-4 py-3">Local / status</th>
                      <th className="px-4 py-3">Aparência</th>
                      <th className="px-4 py-3">Alertas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {records.map((r) => (
                      <tr key={r.id} className="align-top transition hover:bg-[#f7f4ee]/70">
                        <td className="px-4 py-2.5 font-mono text-[11.5px] whitespace-nowrap text-slate-600 tabular-nums">
                          {formatDateShort(r.recordedAt, tz)}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[13px] font-bold whitespace-nowrap text-slate-950 tabular-nums">
                          {formatClock(r.recordedAt, tz)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{r.employeeName}</td>
                        <td className="px-4 py-2.5 text-xs whitespace-nowrap text-slate-700">
                          {PUNCH_LABELS[r.type]}
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="text-xs font-medium text-slate-800">{r.siteName ?? "—"}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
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
                            {r.distanceMeters !== null ? (
                              <span className="font-mono text-[10px] text-slate-500">
                                ~{Math.round(r.distanceMeters)} m
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap tabular-nums">
                          <span
                            className={
                              r.faceScore <= 0.5 ? "font-bold text-brand-700" : "font-bold text-amber-700"
                            }
                          >
                            {r.faceScore.toFixed(2)}
                          </span>
                          <span className="text-slate-400"> / 0,50</span>
                        </td>
                        <td className="px-4 py-2.5">
                          {(r.flags ?? []).length === 0 ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {(r.flags ?? []).map((flag) => (
                                <Badge key={flag} tone="warning">
                                  {FLAG_LABELS[flag] ?? flag}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {records.length >= MAX_ROWS ? (
              <div className="border-t border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                A lista foi limitada às primeiras {MAX_ROWS} marcações do período. Refine o filtro por período ou
                funcionário; a exportação em CSV inclui todas as marcações do intervalo (até 366 dias).
              </div>
            ) : null}
          </section>

          <p className="border-l-2 border-slate-300 pl-3 text-xs leading-relaxed text-slate-500">
            <strong className="font-semibold text-slate-700">Aparência</strong> é a distância entre o descritor ao vivo
            e o cadastro: quanto menor, mais parecido; o limite de aceitação é 0,50. A prova geométrica (68 pontos,
            limite 0,12) também é exigida no aceite, mas o placar gravado no registro é o da aparência.{" "}
            {sites.length === 0 ? "Cadastre locais para que a cerca virtual seja aplicada." : ""}
          </p>
        </>
      )}
    </div>
  );
}
