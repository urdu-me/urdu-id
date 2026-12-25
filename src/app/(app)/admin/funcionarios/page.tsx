import type { Metadata } from "next";
import { asc, eq, sql } from "drizzle-orm";
import { ArrowLeft, KeyRound, UserPlus } from "lucide-react";
import Link from "next/link";
import { EmployeesManager, type EmployeeRow } from "@/components/admin/employees-manager";
import { CopyButton } from "@/components/copy-button";
import { db } from "@/db";
import { faceTemplates, memberships, workSites } from "@/db/app-schema";
import { user } from "@/db/auth-schema";
import { requireManager } from "@/lib/session";

export const metadata: Metadata = { title: "Funcionários" };
export const dynamic = "force-dynamic";

export default async function FuncionariosPage() {
  const ctx = await requireManager();
  const orgId = ctx.organization.id;

  const [rows, faces, siteRows] = await Promise.all([
    db
      .select({
        id: memberships.id,
        userId: memberships.userId,
        role: memberships.role,
        active: memberships.active,
        employeeCode: memberships.employeeCode,
        position: memberships.position,
        department: memberships.department,
        workSiteId: memberships.workSiteId,
        joinedAt: memberships.joinedAt,
        name: user.name,
        email: user.email,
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
      .select({ id: workSites.id, name: workSites.name, active: workSites.active })
      .from(workSites)
      .where(eq(workSites.orgId, orgId))
      .orderBy(asc(workSites.name)),
  ]);

  const facesByUser = new Map(faces.map((f) => [f.userId, f.total]));
  const employees: EmployeeRow[] = rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    name: r.name,
    email: r.email,
    role: r.role,
    active: r.active,
    employeeCode: r.employeeCode,
    position: r.position,
    department: r.department,
    workSiteId: r.workSiteId,
    faceSamples: facesByUser.get(r.userId) ?? 0,
    joinedAt: r.joinedAt.toISOString(),
  }));

  return (
    <div className="space-y-6">
      <header>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-[0.1em] text-slate-500 uppercase transition hover:text-brand-700"
        >
          <ArrowLeft className="size-3.5" /> Gestão
        </Link>
        <div className="mt-2 border-b border-slate-300 pb-5">
          <p className="eyebrow text-brand-700">Equipe</p>
          <h1 className="mt-2 font-display text-[2.1rem] leading-none font-semibold tracking-[-0.025em] text-slate-950 sm:text-[2.75rem]">
            Funcionários
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
            Gerencie quem tem acesso à empresa, cargos, matrículas, a sede de cada pessoa e a biometria facial.
            Desativar alguém encerra as sessões abertas na hora e mantém o histórico de ponto.
          </p>
        </div>
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-300 border-t-[3px] border-t-brand-500 bg-white">
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md border border-slate-900 bg-slate-900 text-brand-300">
              <KeyRound className="size-5" />
            </span>
            <div>
              <p className="font-display text-[1.2rem] leading-tight font-semibold text-slate-950">
                Convide com o código da empresa
              </p>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">
                A pessoa cria a conta em <strong className="font-semibold text-slate-900">/cadastro</strong>, escolhe
                “Tenho um código” e informa os 8 caracteres abaixo. O cadastro entra como funcionário.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <span className="border border-slate-300 border-dashed bg-[#f7f4ee] px-4 py-2.5 font-mono text-xl font-bold tracking-[0.28em] text-slate-950">
              {ctx.organization.joinCode}
            </span>
            <CopyButton value={ctx.organization.joinCode} label="Copiar" copiedLabel="Copiado!" />
            <Link
              href="/admin/configuracoes"
              className="inline-flex h-9 items-center gap-1.5 px-3 font-mono text-[10px] font-semibold tracking-[0.06em] text-brand-700 uppercase transition hover:text-brand-900"
            >
              <UserPlus className="size-4" /> Novo código
            </Link>
          </div>
        </div>
      </section>

      <EmployeesManager
        employees={employees}
        sites={siteRows}
        currentUserId={ctx.userId}
        viewerRole={ctx.membership.role}
      />
    </div>
  );
}
