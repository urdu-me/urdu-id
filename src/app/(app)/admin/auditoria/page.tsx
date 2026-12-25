import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { ArrowLeft, ScrollText, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { db } from "@/db";
import { auditLogs } from "@/db/app-schema";
import { user } from "@/db/auth-schema";
import { GEOFENCE_POLICY_LABELS, ROLE_LABELS } from "@/lib/constants";
import { requireManager } from "@/lib/session";
import { formatDateTimeFull } from "@/lib/time";
import { initials } from "@/lib/utils";

export const metadata: Metadata = { title: "Auditoria" };
export const dynamic = "force-dynamic";

const MAX_ROWS = 200;

const ACTION_LABELS: Record<string, string> = {
  "empresa.criada": "Empresa criada",
  "empresa.configurada": "Configurações alteradas",
  "empresa.codigo_renovado": "Código de convite renovado",
  "membro.entrou": "Funcionário entrou na empresa",
  "funcionario.atualizado": "Funcionário atualizado",
  "local.criado": "Local cadastrado",
  "local.atualizado": "Local atualizado",
  "local.removido": "Local excluído",
  "rosto.cadastrado": "Rosto cadastrado",
  "rosto.removido": "Rosto removido",
  "rosto.redefinido": "Rosto redefinido",
};

const ACTION_TONES: Record<string, "brand" | "success" | "warning" | "neutral" | "info"> = {
  "empresa.criada": "brand",
  "empresa.configurada": "info",
  "empresa.codigo_renovado": "warning",
  "membro.entrou": "success",
  "funcionario.atualizado": "info",
  "local.criado": "success",
  "local.atualizado": "info",
  "local.removido": "warning",
  "rosto.cadastrado": "success",
  "rosto.removido": "warning",
  "rosto.redefinido": "warning",
};

const META_LABELS: Record<string, string> = {
  name: "Nome",
  timezone: "Fuso",
  geofencePolicy: "Cerca virtual",
  radiusMeters: "Raio (m)",
  active: "Ativo",
  role: "Papel",
  position: "Cargo",
  department: "Setor",
  employeeCode: "Matrícula",
  address: "Endereço",
  latitude: "Latitude",
  longitude: "Longitude",
  samples: "Capturas",
  geometry: "Mapa geométrico",
  consentVersion: "Termo LGPD",
  joinCode: "Código",
};

/** Campos que não agregam na leitura da trilha. */
const HIDDEN_META_KEYS = new Set(["joinCode", "latitude", "longitude", "membershipId", "userId", "orgId"]);

function describeMetadata(metadata: Record<string, unknown> | null): string[] {
  if (!metadata) return [];
  const parts: string[] = [];
  for (const [key, raw] of Object.entries(metadata)) {
    if (HIDDEN_META_KEYS.has(key) || raw === undefined || raw === null || raw === "") continue;
    const label = META_LABELS[key] ?? key;
    let value: string;
    if (typeof raw === "boolean") value = raw ? "Sim" : "Não";
    else if (key === "role" && typeof raw === "string" && raw in ROLE_LABELS)
      value = ROLE_LABELS[raw as keyof typeof ROLE_LABELS];
    else if (key === "geofencePolicy" && typeof raw === "string" && raw in GEOFENCE_POLICY_LABELS)
      value = GEOFENCE_POLICY_LABELS[raw as keyof typeof GEOFENCE_POLICY_LABELS].split(" (")[0]!;
    else if (typeof raw === "object") value = JSON.stringify(raw);
    else value = String(raw);
    if (value.length > 60) value = `${value.slice(0, 57)}…`;
    parts.push(`${label}: ${value}`);
  }
  return parts;
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AuditoriaPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireManager();
  const orgId = ctx.organization.id;
  const tz = ctx.organization.timezone;
  const params = await searchParams;
  const rawAction = firstParam(params.acao);
  const actionFilter = rawAction && rawAction in ACTION_LABELS ? rawAction : "";

  const rows = await db
    .select({
      id: auditLogs.id,
      createdAt: auditLogs.createdAt,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      metadata: auditLogs.metadata,
      ipAddress: auditLogs.ipAddress,
      actorName: user.name,
      actorEmail: user.email,
      actorId: user.id,
    })
    .from(auditLogs)
    .leftJoin(user, eq(auditLogs.actorUserId, user.id))
    .where(and(eq(auditLogs.orgId, orgId), ...(actionFilter ? [eq(auditLogs.action, actionFilter)] : [])))
    .orderBy(desc(auditLogs.createdAt))
    .limit(MAX_ROWS);

  return (
    <div className="space-y-6 print:hidden">
      <header>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-[0.1em] text-slate-500 uppercase transition hover:text-brand-700"
        >
          <ArrowLeft className="size-3.5" /> Gestão
        </Link>
        <div className="mt-2 border-b border-slate-300 pb-5">
          <p className="eyebrow text-brand-700">Trilha de operações</p>
          <h1 className="mt-2 font-display text-[2.1rem] leading-none font-semibold tracking-[-0.025em] text-slate-950 sm:text-[2.75rem]">
            Auditoria
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
            Trilha de quem fez o quê na empresa: criação de locais, alterações na equipe e nos papéis, mudanças de
            configuração, renovação do código de convite e gestão da biometria. Útil para investigar divergências e
            para o registro de operações de tratamento (LGPD).
          </p>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <ShieldCheck className="size-4 shrink-0 text-brand-600" />
          <span>
            Mostrando os <strong className="font-semibold text-slate-900">{rows.length}</strong> evento(s) mais
            recente(s)
            {actionFilter ? " deste tipo" : ""}. O horário é o do servidor.
          </span>
        </div>
        <form method="get" action="/admin/auditoria" className="flex flex-wrap items-center gap-2">
          <Select name="acao" defaultValue={actionFilter} aria-label="Filtrar por ação" className="h-10 w-auto min-w-52">
            <option value="">Todas as ações</option>
            {Object.entries(ACTION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Button type="submit" size="sm" variant="secondary">
            Filtrar
          </Button>
          {actionFilter ? (
            <Link
              href="/admin/auditoria"
              className="inline-flex h-9 items-center rounded-md px-2.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-950"
            >
              Limpar
            </Link>
          ) : null}
        </form>
      </div>

      <section className="overflow-hidden rounded-lg border border-slate-300 bg-white">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-14 text-center">
            <span className="flex size-12 items-center justify-center rounded-lg border border-dashed border-slate-300 text-slate-400">
              <ScrollText className="size-6" />
            </span>
            <h2 className="mt-4 font-display text-[1.35rem] leading-tight font-semibold text-slate-950">
              Nenhum evento registrado
            </h2>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
              {actionFilter
                ? "Não houve eventos deste tipo até agora. Escolha outra ação ou limpe o filtro."
                : "As ações administrativas da empresa aparecerão aqui conforme forem acontecendo."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-2 border-slate-900 bg-[#f7f4ee] font-mono text-[9.5px] font-semibold tracking-[0.12em] text-slate-600 uppercase">
                  <th className="px-4 py-3">Quando</th>
                  <th className="px-4 py-3">Quem</th>
                  <th className="px-4 py-3">Ação</th>
                  <th className="px-4 py-3">Detalhes</th>
                  <th className="px-4 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((row) => {
                  const label = ACTION_LABELS[row.action] ?? row.action;
                  const tone = ACTION_TONES[row.action] ?? "neutral";
                  const details = describeMetadata(row.metadata);
                  return (
                    <tr key={row.id} className="align-top transition hover:bg-[#f7f4ee]/70">
                      <td className="px-4 py-2.5 font-mono text-[10.5px] whitespace-nowrap text-slate-600 tabular-nums">
                        {formatDateTimeFull(row.createdAt, tz)}
                      </td>
                      <td className="px-4 py-2.5">
                        {row.actorId ? (
                          <div className="flex items-center gap-2">
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-slate-900 font-mono text-[9.5px] font-bold text-brand-50">
                              {initials(row.actorName ?? "?")}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-900">{row.actorName}</p>
                              <p className="truncate text-[11px] text-slate-500">{row.actorEmail}</p>
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">Sistema / usuário removido</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone={tone}>{label}</Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        {details.length === 0 ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : (
                          <div className="flex max-w-md flex-wrap gap-1.5">
                            {details.map((d) => (
                              <span
                                key={d}
                                className="inline-flex max-w-full items-center border border-slate-200 bg-[#f7f4ee] px-2 py-0.5 font-mono text-[10px] break-words text-slate-700"
                              >
                                {d}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[10.5px] whitespace-nowrap text-slate-500">
                        {row.ipAddress ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rows.length >= MAX_ROWS ? (
          <div className="border-t border-slate-200 bg-[#f7f4ee] px-4 py-3 text-xs text-slate-500">
            A lista mostra os {MAX_ROWS} eventos mais recentes. Use o filtro por ação para encontrar eventos antigos.
          </div>
        ) : null}
      </section>

      <p className="border-l-2 border-slate-300 pl-3 text-xs leading-relaxed text-slate-500">
        A trilha é somente de leitura: não há como editar ou excluir eventos pelo aplicativo. As marcações de ponto têm
        registro próprio de integridade (hash encadeado) na página{" "}
        <Link href="/admin/registros" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
          Registros
        </Link>
        .
      </p>
    </div>
  );
}
