"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Clock3,
  FileClock,
  History,
  LayoutDashboard,
  MapPin,
  ScanFace,
  ScrollText,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { SignOutButton } from "@/components/sign-out-button";
import { ROLE_LABELS } from "@/lib/constants";
import type { MemberRole } from "@/db/app-schema";
import { cn, initials } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean };

const employeeNav: NavItem[] = [
  { href: "/ponto", label: "Ponto", icon: Clock3 },
  { href: "/historico", label: "Histórico", icon: History },
  { href: "/rosto", label: "Meu rosto", icon: ScanFace },
];

const adminNav: NavItem[] = [
  { href: "/admin", label: "Visão geral", icon: LayoutDashboard, exact: true },
  { href: "/admin/funcionarios", label: "Funcionários", icon: Users },
  { href: "/admin/locais", label: "Locais", icon: MapPin },
  { href: "/admin/registros", label: "Registros", icon: FileClock },
  { href: "/admin/relatorios", label: "Relatórios", icon: BarChart3 },
  { href: "/admin/auditoria", label: "Auditoria", icon: ScrollText },
  { href: "/admin/configuracoes", label: "Configurações", icon: Settings },
];

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AppShell({
  user,
  role,
  orgName,
  children,
}: {
  user: { name: string; email: string };
  role: MemberRole;
  orgName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isManager = role === "owner" || role === "admin";

  const mobileNav: NavItem[] = isManager
    ? [...employeeNav, { href: "/admin", label: "Gestão", icon: LayoutDashboard }]
    : employeeNav;

  return (
    <div className="min-h-dvh bg-[#efece4]">
      {/* ============================ SIDEBAR (desktop) ============================ */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-[#141612] text-brand-50 lg:flex print:hidden">
        <div className="px-5 pt-6 pb-5">
          <Logo href="/ponto" dark showTagline />
          <div className="mt-5 flex items-center gap-2.5 border border-white/12 bg-white/[0.04] px-3 py-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-400 font-mono text-[11px] font-bold text-slate-950">
              {initials(orgName)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-brand-50">{orgName}</p>
              <p className="font-mono text-[9px] tracking-[0.14em] text-brand-50/45 uppercase">Sua empresa</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Navegação principal">
          <p className="px-3 pt-2 pb-2 font-mono text-[10px] font-semibold tracking-[0.16em] text-brand-50/40 uppercase">
            Meu ponto
          </p>
          {employeeNav.map((item) => {
            const active = isActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-md border-l-2 px-3 py-2.5 text-sm font-medium transition",
                  active
                    ? "border-brand-400 bg-white/[0.08] text-white"
                    : "border-transparent text-brand-50/65 hover:bg-white/[0.05] hover:text-brand-50",
                )}
              >
                <item.icon className={cn("size-[18px]", active ? "text-brand-300" : "text-brand-50/45")} />
                {item.label}
              </Link>
            );
          })}

          {isManager ? (
            <>
              <p className="px-3 pt-6 pb-2 font-mono text-[10px] font-semibold tracking-[0.16em] text-brand-50/40 uppercase">
                Gestão
              </p>
              {adminNav.map((item) => {
                const active = isActive(pathname, item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-md border-l-2 px-3 py-2.5 text-sm font-medium transition",
                      active
                        ? "border-brand-400 bg-white/[0.08] text-white"
                        : "border-transparent text-brand-50/65 hover:bg-white/[0.05] hover:text-brand-50",
                    )}
                  >
                    <item.icon className={cn("size-[18px]", active ? "text-brand-300" : "text-brand-50/45")} />
                    {item.label}
                  </Link>
                );
              })}
            </>
          ) : null}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-brand-400/40 bg-brand-500/15 font-mono text-[11px] font-bold text-brand-200">
              {initials(user.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-brand-50">{user.name}</p>
              <p className="truncate font-mono text-[10px] tracking-[0.08em] text-brand-50/45 uppercase">
                {ROLE_LABELS[role]}
              </p>
            </div>
            <SignOutButton
              variant="ghost"
              size="icon"
              showLabel={false}
              className="size-9 shrink-0 text-brand-50/55 hover:bg-white/10 hover:text-brand-50"
            />
          </div>
          <p className="mt-2 border-t border-white/10 px-2 pt-3 font-mono text-[8px] font-bold tracking-[0.12em] text-brand-50/35 uppercase">
            Urdume — Ateliê de Software
          </p>
        </div>
      </aside>

      {/* ============================ HEADER (mobile) ============================ */}
      <header className="sticky top-0 z-30 border-b border-slate-300 bg-[#efece4]/95 backdrop-blur-sm lg:hidden print:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <div className="flex min-w-0 items-center gap-3">
            <Logo href="/ponto" className="shrink-0" />
            <span className="hidden h-4 w-px bg-slate-300 min-[380px]:block" aria-hidden />
            <span className="hidden truncate font-mono text-[10px] font-semibold tracking-[0.08em] text-slate-500 uppercase min-[380px]:inline">
              {orgName}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="flex size-8 items-center justify-center rounded-md border border-slate-300 bg-white font-mono text-[10px] font-bold text-slate-700">
              {initials(user.name)}
            </span>
            <SignOutButton variant="ghost" size="icon" showLabel={false} className="size-9" />
          </div>
        </div>
      </header>

      {/* ============================ CONTEÚDO ============================ */}
      <div className="lg:pl-64 print:pl-0">
        <main className="mx-auto w-full max-w-5xl px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pt-10 lg:pb-16 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      {/* ============================ BOTTOM NAV (mobile) ============================ */}
      <nav
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-900 bg-[#f7f4ee]/97 backdrop-blur-sm lg:hidden print:hidden"
        aria-label="Navegação principal"
      >
        <div className={cn("mx-auto grid h-16 max-w-lg", isManager ? "grid-cols-4" : "grid-cols-3")}>
          {mobileNav.map((item) => {
            const active = isActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition",
                  active ? "text-brand-700" : "text-slate-500 active:text-slate-900",
                )}
              >
                {active ? <span className="absolute top-0 h-[3px] w-8 bg-brand-500" aria-hidden /> : null}
                <item.icon className="size-[21px]" strokeWidth={active ? 2.3 : 1.9} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
