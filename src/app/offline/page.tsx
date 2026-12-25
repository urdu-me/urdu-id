import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff } from "lucide-react";

export const metadata: Metadata = { title: "Sem conexão" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#efece4] px-6 text-center">
      <div className="w-full max-w-md border-t-2 border-slate-900 bg-white px-6 py-10 shadow-[5px_5px_0_rgba(20,22,18,0.1)] sm:px-8">
        <span className="mx-auto flex size-14 items-center justify-center rounded-lg bg-slate-900 text-brand-300">
          <WifiOff className="size-6" />
        </span>
        <p className="eyebrow mt-5 text-brand-700">Sem sinal</p>
        <h1 className="mt-2 font-display text-[2rem] leading-tight font-semibold tracking-[-0.02em] text-slate-950">
          Você está sem conexão
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-slate-600">
          O registro de ponto precisa de internet para conferir o mapa facial e carimbar o horário no servidor.
          Verifique sua conexão e tente novamente.
        </p>
        <Link
          href="/ponto"
          className="mt-6 inline-flex h-12 items-center justify-center rounded-lg bg-brand-400 px-7 text-sm font-semibold text-slate-950 transition hover:bg-brand-300"
        >
          Tentar novamente
        </Link>
      </div>
      <p className="mt-8 font-mono text-[9px] font-bold tracking-[0.14em] text-slate-500 uppercase">
        Urdu ID · Urdume — Ateliê de Software
      </p>
    </main>
  );
}
