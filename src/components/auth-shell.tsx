import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo, UrdumeLogo } from "@/components/logo";

const POINTS = [
  ["01", "O rosto vira mapa", "68 pontos geométricos e 128 números de aparência, calculados no celular."],
  ["02", "A foto não sai daí", "Nenhuma imagem é enviada, gravada ou exibida de novo."],
  ["03", "O relógio é o do servidor", "Fuso da empresa, cerca virtual e trilha de auditoria no mesmo lugar."],
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="grid min-h-dvh bg-[#efece4] lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
      {/* Painel editorial (desktop) */}
      <aside className="bg-grid relative hidden flex-col justify-between overflow-hidden border-r-2 border-slate-950 bg-[#141612] p-10 text-[#efece4] lg:flex xl:p-14">
        <Logo dark showTagline />

        <div className="relative pt-4">
          <p className="eyebrow text-[#a3b86c]">Urdu ID — Ponto eletrônico</p>
          <p className="mt-5 max-w-md font-display text-[2.5rem] leading-[1.03] font-extrabold tracking-[-0.03em] text-[#efece4] xl:text-[3rem]">
            Seu ponto em ordem, do primeiro olhar ao fechamento do mês.
          </p>

          <ul className="mt-10 max-w-md">
            {POINTS.map(([n, heading, text]) => (
              <li key={n} className="grid grid-cols-[2.5rem_1fr] gap-3 border-t border-white/15 py-4">
                <span className="font-mono text-[11px] font-bold text-[#a3b86c]">{n}</span>
                <div>
                  <p className="font-display text-lg font-bold text-[#efece4]">{heading}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-[#efece4]/65">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative max-w-md border-t border-white/10 pt-5">
          <p className="text-[11px] leading-relaxed text-[#efece4]/60">
            Projeto em validação. A biometria é tratada como dado sensível (LGPD, art. 11) e só é coletada com
            consentimento específico na tela “Meu rosto”.
          </p>
          <a
            href="https://urdume.vercel.app"
            target="_blank"
            rel="noreferrer"
            aria-label="Urdume — Ateliê de Software (abre o site do ateliê)"
            className="mt-5 inline-flex rounded-sm text-[#efece4] transition-colors hover:text-[#a3b86c] focus-visible:text-[#a3b86c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a3b86c]"
          >
            <UrdumeLogo compact className="items-start" />
          </a>
        </div>
      </aside>

      {/* Formulário */}
      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between px-5 py-4 sm:px-8">
          <Logo showTagline className="lg:hidden" />
          <Link
            href="/"
            className="ml-auto inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-slate-600 uppercase transition hover:text-slate-900"
          >
            <ArrowLeft className="size-3.5" /> Voltar ao início
          </Link>
        </header>

        <main className="flex flex-1 items-center justify-center px-5 py-6 sm:px-8">
          <div className="w-full max-w-md animate-rise pb-10">
            <p className="eyebrow text-brand-700">Acesso</p>
            <h1 className="mt-3 font-display text-[2.2rem] leading-[1.03] font-extrabold tracking-[-0.03em] text-slate-950 sm:text-[2.5rem]">
              {title}
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-600">{subtitle}</p>

            <div className="mt-7 border-t-2 border-slate-900 bg-white px-5 py-6 shadow-[4px_4px_0_rgba(20,22,18,0.08)] sm:px-7 sm:py-7">
              {children}
            </div>

            <p className="mt-6 text-center text-sm text-slate-600">{footer}</p>
          </div>
        </main>
      </div>
    </div>
  );
}
