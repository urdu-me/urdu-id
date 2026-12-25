import Link from "next/link";
import { cn } from "@/lib/utils";

/** Símbolo oficial da Urdume: urdidura (sálvia) e trama (papel) cruzadas, com o fio que escapa (terracota) e o olho da agulha. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-9 shrink-0", className)} aria-hidden>
      <rect width="64" height="64" rx="11" fill="#141612" />
      <g fill="#efece4">
        <rect x="8" y="8" width="48" height="10" />
        <rect x="8" y="27" width="48" height="10" />
        <rect x="8" y="46" width="48" height="10" />
      </g>
      <g fill="#a3b86c">
        <rect x="8" y="8" width="10" height="19" />
        <rect x="8" y="37" width="10" height="19" />
        <rect x="27" y="18" width="10" height="28" />
        <rect x="46" y="8" width="10" height="19" />
        <rect x="46" y="37" width="10" height="19" />
      </g>
      <path d="M53 32C58 32 60 26 59 18" fill="none" stroke="#d96b43" strokeWidth="5" strokeLinecap="round" />
      <circle cx="59" cy="13.4" r="3.4" fill="none" stroke="#d96b43" strokeWidth="2.4" />
    </svg>
  );
}

/** Assinatura em palavra da Urdume (URDUME), do símbolo vetorial oficial. */
export function UrdumeWordmark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 274 48" className={cn("h-5 w-auto", className)} aria-hidden>
      <path
        fill="currentColor"
        d="M0 0h10v48H0zM26 0h10v48H26zM0 38h36v10H0zM44 0h10v48H44zM44 0h34v10H44zM68 10h10v18H68zM44 19h34v10H44zM57 29h11l12 19H68zM88 0h10v48H88zM88 0h40v10H88zM118 0h10v48h-10zM88 38h40v10H88zM136 0h10v48h-10zM162 0h10v48h-10zM136 38h36v10h-36zM180 0h10v48h-10zM220 0h10v48h-10zM190 0h10l9 32h-10zM220 0h10l-9 32h-10zM238 0h10v48h-10zM238 0h36v10h-36zM238 19h28v10h-28zM238 38h36v10h-36z"
      />
    </svg>
  );
}

/**
 * Marca do Urdu ID: símbolo oficial da Urdume + nome do produto.
 * A Urdume — Ateliê de Software aparece como assinatura quando `showTagline` está ligado.
 */
export function Logo({
  href = "/",
  dark = false,
  className,
  showTagline = false,
}: {
  href?: string;
  dark?: boolean;
  className?: string;
  showTagline?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5", className)}
      aria-label="Urdu ID — página inicial · por Urdume, Ateliê de Software"
    >
      <LogoMark className="size-8" />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-display text-[19px] font-extrabold tracking-[0.02em] [word-spacing:0.12em] uppercase",
            dark ? "text-slate-50" : "text-slate-900",
          )}
        >
          Urdu ID
        </span>
        {showTagline ? (
          <span
            className={cn(
              "mt-1 font-mono text-[7.5px] font-bold tracking-[0.12em] uppercase",
              dark ? "text-slate-400" : "text-slate-500",
            )}
          >
            Urdume — Ateliê de Software
          </span>
        ) : null}
      </span>
    </Link>
  );
}
