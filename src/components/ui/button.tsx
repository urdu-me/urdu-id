import type { ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "dark" | "white";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary:
    "border-2 border-slate-900 bg-slate-900 text-brand-300 shadow-sm hover:bg-slate-800 hover:text-brand-200 focus-visible:outline-brand-500 disabled:border-slate-400 disabled:bg-slate-400 disabled:text-slate-100",
  accent:
    "border-2 border-slate-900 bg-brand-400 text-slate-950 shadow-sm hover:bg-brand-300 focus-visible:outline-brand-700 disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-400",
  secondary:
    "border border-slate-300 bg-white text-slate-900 hover:border-slate-900 hover:bg-slate-50 focus-visible:outline-slate-500 disabled:text-slate-400",
  ghost: "text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 focus-visible:outline-slate-500 disabled:text-slate-300",
  danger: "bg-red-700 text-white shadow-sm hover:bg-red-800 focus-visible:outline-red-700 disabled:bg-red-300",
  dark: "bg-slate-900 text-brand-300 shadow-sm hover:bg-slate-800 focus-visible:outline-slate-900 disabled:bg-slate-400",
  white: "bg-white text-slate-900 shadow-sm hover:bg-brand-50 focus-visible:outline-white disabled:bg-white/70 disabled:text-slate-400",
};

const sizes: Record<Size, string> = {
  sm: "h-9 gap-1.5 rounded-md px-3 text-[13px]",
  md: "h-11 gap-2 rounded-lg px-4 text-sm",
  lg: "h-12 gap-2 rounded-lg px-6 text-[15px]",
  icon: "size-10 rounded-lg",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
};

export function Button({
  className,
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-semibold tracking-[-0.005em] transition outline-none focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}
