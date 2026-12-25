import type { Metadata } from "next";
import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { ArrowLeft, Database, KeyRound, Settings2, ShieldCheck } from "lucide-react";
import { JoinCodeManager, LgpdNotice, OrgSettingsForm } from "@/components/admin/settings-panels";
import { db } from "@/db";
import { faceTemplates, memberships } from "@/db/app-schema";
import { BIOMETRIC_CONSENT_VERSION } from "@/lib/constants";
import { requireManager } from "@/lib/session";

export const metadata: Metadata = { title: "Configurações" };
export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const ctx = await requireManager();
  const orgId = ctx.organization.id;

  const [memberAgg, faceAgg] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(memberships)
      .where(eq(memberships.orgId, orgId)),
    db
      .select({ total: sql<number>`count(*)::int`, people: sql<number>`count(distinct ${faceTemplates.userId})::int` })
      .from(faceTemplates)
      .where(eq(faceTemplates.orgId, orgId)),
  ]);

  const members = memberAgg[0]?.total ?? 0;
  const templates = faceAgg[0]?.total ?? 0;
  const peopleWithFace = faceAgg[0]?.people ?? 0;

  const cardHead = (icon: React.ReactNode, eyebrow: string, title: string, description: string) => (
    <header className="flex items-start gap-3 border-b border-slate-300 bg-[#f7f4ee] px-5 py-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-slate-900 bg-slate-900 text-brand-300">
        {icon}
      </span>
      <div>
        <p className="eyebrow text-brand-700">{eyebrow}</p>
        <h2 className="mt-1 font-display text-[1.35rem] leading-none font-semibold tracking-[-0.01em] text-slate-950">
          {title}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{description}</p>
      </div>
    </header>
  );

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
          <p className="eyebrow text-brand-700">Empresa</p>
          <h1 className="mt-2 font-display text-[2.1rem] leading-none font-semibold tracking-[-0.025em] text-slate-950 sm:text-[2.75rem]">
            Configurações
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
            Dados da empresa, fuso horário, regra da cerca virtual e código de convite da equipe.
          </p>
        </div>
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-300 bg-white">
        {cardHead(
          <Settings2 className="size-4.5" />,
          "Regras gerais",
          "Dados da empresa e regras",
          "Alterações valem para todos os usuários da empresa.",
        )}
        <div className="p-5">
          <OrgSettingsForm
            initialName={ctx.organization.name}
            initialTimezone={ctx.organization.timezone}
            initialPolicy={ctx.organization.geofencePolicy}
          />
        </div>
      </section>

      <section className="overflow-hidden rounded-lg border border-slate-300 bg-white">
        {cardHead(
          <KeyRound className="size-4.5" />,
          "Convite",
          "Código de convite da equipe",
          "Quem tem o código consegue entrar na empresa como funcionário.",
        )}
        <div className="p-5">
          <JoinCodeManager initialCode={ctx.organization.joinCode} employeeCount={members} />
        </div>
      </section>

      <section className="overflow-hidden rounded-lg border border-slate-300 bg-white">
        {cardHead(
          <ShieldCheck className="size-4.5" />,
          "LGPD",
          "Biometria, privacidade e LGPD",
          "Como o sistema trata os dados sensíveis dos funcionários.",
        )}
        <div className="p-5">
          <LgpdNotice consentVersion={BIOMETRIC_CONSENT_VERSION} />
        </div>
      </section>

      <section className="rounded-lg border border-slate-300 bg-white px-5 py-4">
        <div className="flex items-start gap-2.5">
          <Database className="mt-0.5 size-4.5 shrink-0 text-slate-400" />
          <div>
            <p className="eyebrow text-slate-600">Dados armazenados nesta empresa</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {members} vínculo(s) de equipe · {peopleWithFace} pessoa(s) com rosto cadastrado · {templates} mapa(s)
              facial(is) vetorial(is) — 68 pontos geométricos + 128 números de aparência por captura. Nenhuma imagem é
              armazenada.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
