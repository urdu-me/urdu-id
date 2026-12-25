"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, KeyRound, RefreshCw, Save, ShieldCheck, TriangleAlert } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldHint, Input, Label, Select } from "@/components/ui/form";
import { GEOFENCE_POLICY_LABELS } from "@/lib/constants";
import type { GeofencePolicy } from "@/db/app-schema";
import { BR_TIMEZONES } from "@/lib/timezones";
import { cn } from "@/lib/utils";

/* ----------------------------- Configurações gerais ----------------------------- */

const POLICY_ORDER: GeofencePolicy[] = ["alerta", "bloqueio", "livre"];

const POLICY_HINTS: Record<GeofencePolicy, string> = {
  alerta: "Registra o ponto mesmo fora da área ou sem GPS, mas marca um alerta para o gestor revisar.",
  bloqueio: "Só aceita o registro quando a localização estiver dentro de um local ativo. Sem GPS, recusa.",
  livre: "Não valida localização. Útil para equipes externas ou durante os primeiros testes.",
};

export function OrgSettingsForm({
  initialName,
  initialTimezone,
  initialPolicy,
}: {
  initialName: string;
  initialTimezone: string;
  initialPolicy: GeofencePolicy;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [timezone, setTimezone] = useState(initialTimezone);
  const [policy, setPolicy] = useState<GeofencePolicy>(initialPolicy);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const zones = BR_TIMEZONES.some((tz) => tz.value === timezone)
    ? BR_TIMEZONES
    : [{ value: timezone, label: timezone }, ...BR_TIMEZONES];

  const dirty = name.trim() !== initialName || timezone !== initialTimezone || policy !== initialPolicy;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);

    if (name.trim().length < 2) {
      setError("Informe o nome da empresa.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), timezone, geofencePolicy: policy }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível salvar as configurações.");
        return;
      }
      setInfo("Configurações salvas. As mudanças valem para os próximos acessos e marcações.");
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {info ? <Alert tone="success">{info}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <Label htmlFor="org-name">Nome da empresa</Label>
          <Input
            id="org-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            autoComplete="organization"
            required
          />
          <FieldHint>Aparece no topo do app e nos relatórios internos.</FieldHint>
        </Field>
        <Field>
          <Label htmlFor="org-timezone">Fuso horário</Label>
          <Select id="org-timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
            {zones.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </Select>
          <FieldHint>Define o horário exibido e o corte de um dia para o outro (meia-noite local).</FieldHint>
        </Field>
      </div>

      <fieldset>
        <legend className="eyebrow mb-2 text-slate-600">Cerca virtual (geocerca)</legend>
        <div className="grid gap-2.5">
          {POLICY_ORDER.map((option) => {
            const active = policy === option;
            return (
              <label
                key={option}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition",
                  active
                    ? "border-slate-900 border-l-[3px] border-l-brand-500 bg-[#f7f4ee]"
                    : "border-slate-300 bg-white hover:border-slate-500",
                )}
              >
                <input
                  type="radio"
                  name="geofencePolicy"
                  value={option}
                  checked={active}
                  onChange={() => setPolicy(option)}
                  className="mt-0.5 size-4.5 shrink-0 accent-brand-600"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-950">
                    {GEOFENCE_POLICY_LABELS[option].split(" (")[0]}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{POLICY_HINTS[option]}</span>
                </span>
              </label>
            );
          })}
        </div>
        <FieldHint>
          Sem nenhum local ativo cadastrado, a cerca virtual não é aplicada em nenhuma das políticas. Cadastre os locais
          em “Locais”.
        </FieldHint>
      </fieldset>

      <div className="flex flex-col-reverse items-stretch gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-end">
        {!dirty ? (
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.06em] text-slate-400 uppercase sm:mr-auto">
            <Check className="size-3.5" /> Tudo salvo
          </span>
        ) : (
          <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-amber-700 uppercase sm:mr-auto">
            Há alterações não salvas.
          </span>
        )}
        <Button type="submit" loading={saving} disabled={!dirty}>
          {!saving ? <Save className="size-4" /> : null}
          Salvar configurações
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------- Código de convite ------------------------------- */

export function JoinCodeManager({ initialCode, employeeCount }: { initialCode: string; employeeCount: number }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function regenerate() {
    if (
      !window.confirm(
        "Gerar um novo código? O código atual deixa de funcionar para novos cadastros. Quem já está na equipe não é afetado.",
      )
    ) {
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/admin/config/codigo", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { joinCode?: string; error?: string };
      if (!res.ok || !data.joinCode) {
        setError(data.error ?? "Não foi possível gerar um novo código.");
        return;
      }
      setCode(data.joinCode);
      setInfo("Novo código gerado. Compartilhe apenas com quem deve entrar na empresa.");
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      {info ? <Alert tone="success">{info}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2.5 border border-slate-300 border-dashed bg-[#f7f4ee] px-5 py-3">
          <KeyRound className="size-5 text-brand-600" />
          <span className="font-mono text-2xl font-bold tracking-[0.3em] text-slate-950">{code}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyButton value={code} label="Copiar código" copiedLabel="Copiado!" variant="primary" size="md" />
          <Button variant="secondary" loading={loading} onClick={() => void regenerate()}>
            {!loading ? <RefreshCw className="size-4" /> : null}
            Gerar novo código
          </Button>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        Compartilhe este código com os funcionários. Na tela de cadastro eles criam a conta, escolhem “Tenho um código”
        e informam os 8 caracteres. {employeeCount > 0 ? `Hoje ${employeeCount} pessoa(s) usam a empresa.` : ""} Ao
        gerar um novo, o anterior é invalidado imediatamente.
      </p>
    </div>
  );
}

/* ---------------------------------- LGPD info ---------------------------------- */

export function LgpdNotice({ consentVersion }: { consentVersion: string }) {
  return (
    <div className="space-y-4 text-sm leading-relaxed text-slate-600">
      <p className="flex items-start gap-2.5 border-l-[3px] border-brand-600 bg-[#f7f4ee] px-4 py-3">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-600" />
        <span>
          <strong className="font-semibold text-slate-950">O que guardamos:</strong> apenas o mapa vetorial do rosto,
          calculado no celular do funcionário — 68 pontos geométricos normalizados (136 números) e uma assinatura de
          aparência de 128 números. Fotos e vídeos da câmera nunca são enviados nem armazenados.
        </span>
      </p>
      <ul className="space-y-2 pl-0 text-xs leading-relaxed text-slate-600">
        {[
          <>
            <strong className="font-semibold text-slate-900">Base legal:</strong> consentimento específico e destacado
            do titular para dado biométrico (LGPD, art. 11, I), registrado com data e versão do termo (atual:{" "}
            <span className="font-mono text-slate-800">{consentVersion}</span>) na tabela de vínculos.
          </>,
          <>
            <strong className="font-semibold text-slate-900">Duas provas no aceite:</strong> o servidor só aceita a
            marcação quando a geometria normalizada (68 pontos) e a aparência ficam dentro dos limites do cadastro; a
            comparação não usa imagem.
          </>,
          <>
            <strong className="font-semibold text-slate-900">Revogação:</strong> o próprio funcionário apaga os dados
            faciais na tela “Meu rosto”; o gestor pode redefinir o rosto de alguém em “Funcionários”. Nesses casos os
            modelos são excluídos do banco.
          </>,
          <>
            <strong className="font-semibold text-slate-900">Finalidade:</strong> exclusivamente confirmar a identidade
            nas marcações de ponto. Os vetores não permitem reconstruir a imagem do rosto.
          </>,
          <>
            <strong className="font-semibold text-slate-900">Localização:</strong> solicitada apenas no momento da
            marcação, sem rastreamento contínuo. É gravada com latitude, longitude, precisão, distância até o local e o
            status (dentro/fora/sem localização).
          </>,
          <>
            <strong className="font-semibold text-slate-900">Auditoria:</strong> ações administrativas (alterações de
            equipe, locais, configurações e biometria) ficam registradas em log de auditoria com autor e data.
          </>,
        ].map((content, i) => (
          <li key={i} className="flex items-start gap-2.5 border-t border-slate-200 pt-2 first:border-t-0 first:pt-0">
            <span className="mt-1 font-mono text-[10px] font-bold text-brand-600">{String(i + 1).padStart(2, "0")}</span>
            <span>{content}</span>
          </li>
        ))}
      </ul>
      <p className="flex items-start gap-2 border-l-2 border-amber-500 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
        <span>
          Este sistema está em validação e não substitui, por si só, a homologação exigida pela legislação trabalhista
          (Portaria MTP 671/2021 e correlatas). Avalie com o jurídico da empresa o RIPD e o contrato com os titulares
          antes de uso em produção.
        </span>
      </p>
    </div>
  );
}
