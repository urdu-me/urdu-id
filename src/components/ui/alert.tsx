import type { HTMLAttributes, ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "error" | "success" | "info" | "warning";

const tones: Record<Tone, { box: string; icon: ReactNode }> = {
  error: {
    box: "border-red-200 border-l-red-600 bg-red-50 text-red-900",
    icon: <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-700" aria-hidden />,
  },
  success: {
    box: "border-emerald-200 border-l-emerald-700 bg-emerald-50 text-emerald-900",
    icon: <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />,
  },
  info: {
    box: "border-sky-200 border-l-sky-700 bg-sky-50 text-sky-900",
    icon: <Info className="mt-0.5 size-4 shrink-0 text-sky-700" aria-hidden />,
  },
  warning: {
    box: "border-amber-200 border-l-amber-600 bg-amber-50 text-amber-900",
    icon: <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />,
  },
};

export function Alert({
  tone = "error",
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: Tone }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border border-l-[3px] px-3.5 py-3 text-[13px] leading-relaxed",
        tones[tone].box,
        className,
      )}
      {...props}
    >
      {tones[tone].icon}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
