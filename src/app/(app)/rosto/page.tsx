import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { ShieldCheck } from "lucide-react";
import { FaceEnroll } from "@/components/face-enroll";
import { db } from "@/db";
import { faceTemplates } from "@/db/app-schema";
import { BIOMETRIC_CONSENT_VERSION, FACE_ENROLLMENT_SAMPLES } from "@/lib/constants";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: "Meu rosto" };
export const dynamic = "force-dynamic";

export default async function RostoPage() {
  const ctx = await requireMember();
  const orgId = ctx.organization.id;

  const templates = await db
    .select({ id: faceTemplates.id })
    .from(faceTemplates)
    .where(and(eq(faceTemplates.orgId, orgId), eq(faceTemplates.userId, ctx.userId)));

  const hasFace = templates.length > 0;

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-300 pb-5">
        <p className="eyebrow text-brand-700">Biometria facial</p>
        <h1 className="mt-2 font-display text-[2.35rem] leading-none font-semibold tracking-[-0.025em] text-slate-950 sm:text-[3rem]">
          Meu rosto
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
          O cadastro facial é feito uma única vez e fica vinculado ao seu usuário na empresa. O mapeamento acontece no
          seu celular; o servidor recebe apenas o mapa vetorial do rosto — 68 pontos de geometria e 128 números de
          aparência.
        </p>
      </header>

      <FaceEnroll
        hasFace={hasFace}
        sampleCount={templates.length}
        consentAt={
          ctx.membership.biometricConsentRevokedAt
            ? null
            : (ctx.membership.biometricConsentAt?.toISOString() ?? null)
        }
        consentVersion={ctx.membership.biometricConsentVersion}
        consentVersionCurrent={BIOMETRIC_CONSENT_VERSION}
        timezone={ctx.organization.timezone}
        requiredSamples={FACE_ENROLLMENT_SAMPLES}
      />

      <p className="flex max-w-3xl items-start gap-2.5 border-l-2 border-brand-500 bg-white/70 px-4 py-3 text-xs leading-relaxed text-slate-600">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" />
        <span>
          <strong className="font-semibold text-slate-900">Privacidade:</strong> não enviamos, não gravamos e não
          exibimos sua foto. O navegador transforma o rosto em um mapa de 68 pontos geométricos e 128 números de
          aparência, comparado ao cadastro a cada marcação de ponto. Você pode apagar esses dados a qualquer momento
          nesta tela (LGPD, art. 18).
        </span>
      </p>
    </div>
  );
}
