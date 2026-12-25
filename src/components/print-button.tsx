"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Abre a caixa de impressão do navegador (também serve para “Salvar como PDF”). */
export function PrintButton({ label = "Imprimir", variant = "secondary" }: { label?: string; variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  return (
    <Button type="button" variant={variant} onClick={() => window.print()} className="print:hidden">
      <Printer className="size-4" /> {label}
    </Button>
  );
}
