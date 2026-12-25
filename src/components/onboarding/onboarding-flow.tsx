"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, KeyRound, Plus, UserPlus } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldHint, Input, Label, Select } from "@/components/ui/form";
import { BR_TIMEZONES } from "@/lib/timezones";
import { cn } from "@/lib/utils";

type Tab = "criar" | "entrar";

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    let data: Record<string, unknown> = {};
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      // resposta sem JSON
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Não foi possível conectar ao servidor. Verifique sua internet." } };
  }
}

export function OnboardingFlow({ initialCode = "" }: { initialCode?: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialCode ? "entrar" : "criar");

  // criar empresa
  const [orgName, setOrgName] = useState("");
  const [timezone, setTimezone] = useState("America/Sao_Paulo");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // entrar com código
  const [code, setCode] = useState(initialCode.toUpperCase().slice(0, 8));
  const [employeeCode, setEmployeeCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    if (orgName.trim().length < 2) {
      setCreateError("Informe o nome da empresa.");
      return;
    }
    setCreating(true);
    const res = await postJson("/api/empresa", { name: orgName.trim(), timezone });
    setCreating(false);
    if (!res.ok) {
      if (res.data.code === "ALREADY_MEMBER") {
        router.replace("/ponto");
        router.refresh();
        return;
      }
      setCreateError(typeof res.data.error === "string" ? res.data.error : "Não foi possível criar a empresa.");
      return;
    }
    router.replace("/admin");
    router.refresh();
  }

  async function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJoinError(null);
    const cleanCode = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (cleanCode.length !== 8) {
      setJoinError("O código da empresa tem 8 caracteres. Confira com o seu gestor.");
      return;
    }
    setJoining(true);
    const res = await postJson("/api/empresa/entrar", {
      code: cleanCode,
      employeeCode: employeeCode.trim() || undefined,
    });
    setJoining(false);
    if (!res.ok) {
      if (res.data.code === "ALREADY_MEMBER") {
        router.replace("/ponto");
        router.refresh();
        return;
      }
      setJoinError(typeof res.data.error === "string" ? res.data.error : "Não foi possível entrar na empresa.");
      return;
    }
    router.replace("/rosto");
    router.refresh();
  }

  return (
    <div className="w-full max-w-xl animate-rise">
      <div className="border-t-2 border-slate-900 bg-white shadow-[5px_5px_0_rgba(20,22,18,0.08)]">
        <div className="grid grid-cols-2 border-b border-slate-300" role="tablist" aria-label="Tipo de acesso">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "criar"}
            onClick={() => setTab("criar")}
            className={cn(
              "relative flex h-12 items-center justify-center gap-2 font-mono text-[11px] font-semibold tracking-[0.1em] uppercase transition",
              tab === "criar"
                ? "bg-slate-900 text-brand-50"
                : "text-slate-500 hover:bg-slate-50 hover:text-slate-900",
            )}
          >
            <Building2 className="size-4" /> Criar empresa
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "entrar"}
            onClick={() => setTab("entrar")}
            className={cn(
              "relative flex h-12 items-center justify-center gap-2 border-l border-slate-300 font-mono text-[11px] font-semibold tracking-[0.1em] uppercase transition",
              tab === "entrar"
                ? "bg-slate-900 text-brand-50"
                : "text-slate-500 hover:bg-slate-50 hover:text-slate-900",
            )}
          >
            <KeyRound className="size-4" /> Tenho um código
          </button>
        </div>

        <div className="p-5 sm:p-8">
          {tab === "criar" ? (
            <form onSubmit={handleCreate} className="space-y-5" noValidate>
              <div>
                <p className="eyebrow text-brand-700">Passo 01 · Sua empresa</p>
                <h1 className="mt-2 font-display text-[1.85rem] leading-tight font-semibold tracking-[-0.015em] text-slate-950">
                  Cadastre sua empresa
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Você será o dono e poderá convidar o time em seguida. É possível ajustar tudo depois.
                </p>
              </div>

              {createError ? <Alert tone="error">{createError}</Alert> : null}

              <Field>
                <Label htmlFor="org-name">Nome da empresa</Label>
                <Input
                  id="org-name"
                  placeholder="Ex.: Padaria Estrela Ltda"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  autoComplete="organization"
                  maxLength={100}
                  required
                  autoFocus
                />
              </Field>

              <Field>
                <Label htmlFor="org-tz">Fuso horário</Label>
                <Select id="org-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                  {BR_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </Select>
                <FieldHint>Usado para agrupar as marcações por dia e calcular as horas.</FieldHint>
              </Field>

              <Button type="submit" variant="accent" size="lg" loading={creating} className="w-full">
                {!creating ? <Plus className="size-4.5" /> : null}
                Criar empresa
              </Button>
            </form>
          ) : (
            <form onSubmit={handleJoin} className="space-y-5" noValidate>
              <div>
                <p className="eyebrow text-brand-700">Passo 01 · Sua equipe</p>
                <h1 className="mt-2 font-display text-[1.85rem] leading-tight font-semibold tracking-[-0.015em] text-slate-950">
                  Entrar na equipe
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Peça o código de 8 caracteres para o gestor da sua empresa. Depois você cadastra o mapa do seu rosto.
                </p>
              </div>

              {joinError ? <Alert tone="error">{joinError}</Alert> : null}

              <Field>
                <Label htmlFor="join-code">Código da empresa</Label>
                <Input
                  id="join-code"
                  placeholder="ABCD2345"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={8}
                  className="font-mono text-lg tracking-[0.25em] uppercase"
                  required
                  autoFocus
                />
              </Field>

              <Field>
                <Label htmlFor="employee-code">
                  Matrícula <span className="font-sans font-normal tracking-normal text-slate-400 normal-case">(opcional)</span>
                </Label>
                <Input
                  id="employee-code"
                  placeholder="Ex.: 0042"
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value)}
                  maxLength={30}
                />
                <FieldHint>Se a empresa usa matrícula, informe. O gestor também pode preencher depois.</FieldHint>
              </Field>

              <Button type="submit" variant="accent" size="lg" loading={joining} className="w-full">
                {!joining ? <UserPlus className="size-4.5" /> : null}
                Entrar na empresa <ArrowRight className="size-4.5" />
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
