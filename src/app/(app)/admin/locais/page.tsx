import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { ArrowLeft, Settings } from "lucide-react";
import { SitesManager, type SiteRow } from "@/components/admin/sites-manager";
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { memberships, workSites } from "@/db/app-schema";
import { GEOFENCE_POLICY_LABELS } from "@/lib/constants";
import { requireManager } from "@/lib/session";

export const metadata: Metadata = { title: "Locais" };
export const dynamic = "force-dynamic";

export default async function LocaisPage() {
  const ctx = await requireManager();
  const orgId = ctx.organization.id;

  const [rows, linked] = await Promise.all([
    db.select().from(workSites).where(eq(workSites.orgId, orgId)).orderBy(asc(workSites.name)),
    db
      .select({ workSiteId: memberships.workSiteId, total: sql<number>`count(*)::int` })
      .from(memberships)
      .where(eq(memberships.orgId, orgId))
      .groupBy(memberships.workSiteId),
  ]);

  const linkedBySite = new Map(
    linked.filter((l): l is { workSiteId: string; total: number } => l.workSiteId !== null).map((l) => [l.workSiteId, l.total]),
  );

  const sites: SiteRow[] = rows
    .map((s) => ({
      id: s.id,
      name: s.name,
      address: s.address,
      latitude: s.latitude,
      longitude: s.longitude,
      radiusMeters: s.radiusMeters,
      active: s.active,
      linkedEmployees: linkedBySite.get(s.id) ?? 0,
    }))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "pt-BR"));

  const policy = ctx.organization.geofencePolicy;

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
            <p className="eyebrow text-brand-700">Cerca virtual</p>
            <h1 className="mt-2 font-display text-[2.1rem] leading-none font-semibold tracking-[-0.025em] text-slate-950 sm:text-[2.75rem]">
              Locais e cerca virtual
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
              Cadastre os endereços da empresa com um raio de tolerância. Em{" "}
              <strong className="font-semibold text-slate-900">Funcionários</strong>, cada pessoa pode ser vinculada à
              sede onde trabalha e só registra ponto dentro da cerca dela; quem fica sem sede fixa pode registrar em
              qualquer local ativo. A cada marcação o servidor confere a distância entre o celular e o local.
            </p>
          </div>
          <Badge tone={policy === "livre" ? "neutral" : policy === "bloqueio" ? "brand" : "info"}>
            Política: {GEOFENCE_POLICY_LABELS[policy].split(" (")[0]}
          </Badge>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 border-l-[3px] border-brand-500 bg-white px-4 py-3 text-xs text-slate-600">
        <Settings className="size-4 shrink-0 text-brand-600" />
        <span>
          A política atual é <strong className="font-semibold text-slate-900">{GEOFENCE_POLICY_LABELS[policy]}</strong>.
          Você pode alterá-la em{" "}
          <Link href="/admin/configuracoes" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
            Configurações
          </Link>
          .
        </span>
      </div>

      <SitesManager sites={sites} policy={policy} />
    </div>
  );
}
