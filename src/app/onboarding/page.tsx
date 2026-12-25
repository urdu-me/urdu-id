import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { Logo } from "@/components/logo";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { SignOutButton } from "@/components/sign-out-button";
import { Alert } from "@/components/ui/alert";
import { getMemberContext, requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Configuração inicial" };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser();
  const ctx = await getMemberContext();

  if (ctx?.membership.active) {
    redirect(ctx.membership.role === "employee" ? "/ponto" : "/admin");
  }

  const params = await searchParams;
  const rawCode = typeof params.codigo === "string" ? params.codigo : "";
  const initialCode = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);

  return (
    <div className="flex min-h-dvh flex-col bg-[#efece4]">
      <header className="border-b border-slate-300">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Logo showTagline />
          <SignOutButton />
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12 sm:px-6">
        {ctx && !ctx.membership.active ? (
          <div className="w-full max-w-xl animate-rise space-y-4">
            <Alert tone="warning">
              <p className="font-semibold">Seu acesso à empresa {ctx.organization.name} está desativado.</p>
              <p className="mt-1">
                Fale com o gestor para reativar. Se preferir, você pode criar uma nova empresa com esta conta.
              </p>
            </Alert>
            <OnboardingFlow initialCode={initialCode} />
          </div>
        ) : (
          <>
            <div className="max-w-xl animate-rise text-center">
              <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.16em] text-brand-700 uppercase">
                <ShieldAlert className="size-3.5" /> Falta só um passo
              </p>
              <h1 className="mt-3 font-display text-[2.15rem] leading-[1.06] font-semibold tracking-[-0.02em] text-slate-950 sm:text-[2.6rem]">
                Olá, {ctx ? ctx.userName.split(" ")[0] : "bem-vindo(a)"}. Vamos configurar seu acesso.
              </h1>
              <p className="mx-auto mt-3 max-w-lg text-[15px] leading-relaxed text-slate-600">
                Crie a empresa se você é o responsável, ou entre na equipe usando o código de 8 caracteres
                compartilhado pelo gestor.
              </p>
            </div>
            <OnboardingFlow initialCode={initialCode} />
          </>
        )}
      </main>
    </div>
  );
}
