"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Crosshair,
  LocateFixed,
  MapPin,
  Pencil,
  Plus,
  Power,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldHint, Input, Label } from "@/components/ui/form";

export type SiteRow = {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  active: boolean;
  /** Quantos funcionários estão vinculados a este local como sede fixa. */
  linkedEmployees: number;
};

type FormState = {
  name: string;
  address: string;
  latitude: string;
  longitude: string;
  radiusMeters: string;
  active: boolean;
};

const EMPTY_FORM: FormState = {
  name: "",
  address: "",
  latitude: "",
  longitude: "",
  radiusMeters: "100",
  active: true,
};

function formFromSite(site: SiteRow): FormState {
  return {
    name: site.name,
    address: site.address ?? "",
    latitude: String(site.latitude),
    longitude: String(site.longitude),
    radiusMeters: String(site.radiusMeters),
    active: site.active,
  };
}

function formatCoord(value: number): string {
  return value.toFixed(5);
}

export function SitesManager({ sites, policy }: { sites: SiteRow[]; policy: "livre" | "alerta" | "bloqueio" }) {
  const router = useRouter();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  function openNew() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setLocError(null);
    setError(null);
    setInfo(null);
    setFormOpen(true);
  }

  function openEdit(site: SiteRow) {
    setEditingId(site.id);
    setForm(formFromSite(site));
    setLocError(null);
    setError(null);
    setInfo(null);
    setFormOpen(true);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setLocError(null);
  }

  function useCurrentLocation() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLocError("Este navegador não oferece localização por GPS.");
      return;
    }
    setLocating(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setForm((f) => ({
          ...f,
          latitude: position.coords.latitude.toFixed(6),
          longitude: position.coords.longitude.toFixed(6),
        }));
        setLocating(false);
        setInfo(
          `Localização preenchida com precisão de ±${Math.round(position.coords.accuracy)} m. Confira o ponto no mapa da sua região.`,
        );
      },
      (err) => {
        setLocating(false);
        setLocError(
          err.code === err.PERMISSION_DENIED
            ? "Permissão de localização negada. Libere o GPS nas configurações do navegador ou informe as coordenadas manualmente."
            : "Não foi possível obter sua localização agora. Tente em local aberto ou informe as coordenadas manualmente.",
        );
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const name = form.name.trim();
    const lat = Number(form.latitude.replace(",", "."));
    const lng = Number(form.longitude.replace(",", "."));
    const radius = Math.round(Number(form.radiusMeters));

    if (name.length < 2) {
      setError("Informe um nome para o local (ex.: Matriz, Loja Centro).");
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setError("Latitude inválida. Use um valor entre -90 e 90 (ex.: -23.550520).");
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      setError("Longitude inválida. Use um valor entre -180 e 180 (ex.: -46.633308).");
      return;
    }
    if (!Number.isFinite(radius) || radius < 20 || radius > 5000) {
      setError("O raio da cerca deve ficar entre 20 e 5000 metros.");
      return;
    }

    const payload = {
      name,
      address: form.address.trim() || null,
      latitude: Math.round(lat * 1e6) / 1e6,
      longitude: Math.round(lng * 1e6) / 1e6,
      radiusMeters: radius,
      active: form.active,
    };

    setSaving(true);
    try {
      const res = await fetch(editingId ? `/api/admin/locais/${editingId}` : "/api/admin/locais", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível salvar o local.");
        return;
      }
      setInfo(editingId ? `Local “${name}” atualizado.` : `Local “${name}” cadastrado.`);
      closeForm();
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(site: SiteRow) {
    setBusyId(site.id);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch(`/api/admin/locais/${site.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !site.active }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível atualizar o local.");
        return;
      }
      setInfo(site.active ? `Local “${site.name}” desativado.` : `Local “${site.name}” reativado.`);
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor. Tente novamente.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeSite(site: SiteRow) {
    const linkedNote =
      site.linkedEmployees > 0
        ? ` ${site.linkedEmployees} ${site.linkedEmployees === 1 ? "pessoa vinculada fica" : "pessoas vinculadas ficam"} sem sede fixa e passa(m) a poder registrar em qualquer local ativo.`
        : "";
    if (
      !window.confirm(
        `Excluir o local “${site.name}”? Os registros de ponto antigos continuam guardados, mas perdem o vínculo com este local.${linkedNote}`,
      )
    ) {
      return;
    }
    setBusyId(site.id);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch(`/api/admin/locais/${site.id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível excluir o local.");
        return;
      }
      if (editingId === site.id) closeForm();
      setInfo(`Local “${site.name}” excluído.`);
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor. Tente novamente.");
    } finally {
      setBusyId(null);
    }
  }

  const radiusNumber = Math.max(20, Math.min(5000, Math.round(Number(form.radiusMeters) || 0)));
  const activeCount = sites.filter((s) => s.active).length;

  return (
    <div className="space-y-4">
      {info ? (
        <Alert tone="success" className="animate-rise">
          {info}
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="error" className="animate-rise">
          {error}
        </Alert>
      ) : null}

      {policy !== "livre" && activeCount === 0 ? (
        <Alert tone="warning">
          A política de cerca virtual está como <strong className="font-semibold">alerta</strong> ou{" "}
          <strong className="font-semibold">bloqueio</strong>, mas nenhum local está ativo. Enquanto não houver local
          ativo, a cerca virtual não é aplicada e todas as marcações ficam como “sem local cadastrado”.
        </Alert>
      ) : null}

      {!formOpen ? (
        <Button
          size="lg"
          variant="accent"
          className="w-full shadow-[4px_4px_0_#141612] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none sm:w-auto"
          onClick={openNew}
        >
          <Plus className="size-4.5" /> Cadastrar local de trabalho
        </Button>
      ) : null}

      {/* Formulário */}
      {formOpen ? (
        <section className="animate-rise overflow-hidden rounded-lg border border-slate-300 border-t-[3px] border-t-brand-500 bg-white shadow-[4px_4px_0_rgba(20,22,18,0.07)]">
          <header className="flex items-start justify-between gap-3 border-b border-slate-200 bg-[#f7f4ee] px-4 py-4 sm:px-5">
            <div>
              <p className="eyebrow text-brand-700">{editingId ? "Editar local" : "Novo local"}</p>
              <h2 className="mt-1 font-display text-[1.5rem] leading-none font-semibold tracking-[-0.01em] text-slate-950">
                {editingId ? "Editar local de trabalho" : "Novo local de trabalho"}
              </h2>
              <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-slate-500">
                O ponto será considerado dentro da área quando o celular estiver a até{" "}
                <strong className="font-semibold text-slate-800">{radiusNumber} m</strong> deste ponto de referência.
              </p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="flex size-9 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-white hover:text-slate-950"
              aria-label="Fechar formulário"
            >
              <X className="size-5" />
            </button>
          </header>

          <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-5" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <Label htmlFor="site-name">Nome do local</Label>
                <Input
                  id="site-name"
                  placeholder="Ex.: Matriz, Loja Centro, Obra Norte"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  maxLength={80}
                  autoFocus
                  required
                />
              </Field>
              <Field>
                <Label htmlFor="site-address">
                  Endereço <span className="font-sans font-normal tracking-normal text-slate-400 normal-case">(opcional)</span>
                </Label>
                <Input
                  id="site-address"
                  placeholder="Rua, número, bairro, cidade"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  maxLength={200}
                />
              </Field>
            </div>

            {/* Coordenadas */}
            <div className="rounded-lg border border-slate-300 bg-[#f7f4ee] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-950">Ponto de referência (GPS)</p>
                  <p className="text-xs text-slate-500">Fique no local e use o botão, ou digite as coordenadas.</p>
                </div>
                <Button type="button" variant="secondary" size="sm" loading={locating} onClick={useCurrentLocation}>
                  {!locating ? <LocateFixed className="size-4" /> : null}
                  Usar minha localização atual
                </Button>
              </div>

              {locError ? (
                <Alert tone="warning" className="mt-3">
                  {locError}
                </Alert>
              ) : null}

              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Field>
                  <Label htmlFor="site-lat">Latitude</Label>
                  <Input
                    id="site-lat"
                    inputMode="decimal"
                    placeholder="-23.550520"
                    value={form.latitude}
                    onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                    autoComplete="off"
                    className="bg-white"
                    required
                  />
                </Field>
                <Field>
                  <Label htmlFor="site-lng">Longitude</Label>
                  <Input
                    id="site-lng"
                    inputMode="decimal"
                    placeholder="-46.633308"
                    value={form.longitude}
                    onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                    autoComplete="off"
                    className="bg-white"
                    required
                  />
                </Field>
              </div>
              <FieldHint>
                Você encontra as coordenadas clicando com o botão direito sobre o local no Google Maps (o primeiro
                número é a latitude; use ponto como separador decimal).
              </FieldHint>
            </div>

            {/* Raio */}
            <div className="rounded-lg border border-slate-300 bg-[#f7f4ee] p-4">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="site-radius" className="mb-0">
                  Raio da cerca virtual
                </Label>
                <span className="border border-slate-900 bg-white px-2.5 py-1 font-mono text-sm font-bold text-slate-950">
                  {radiusNumber} m
                </span>
              </div>
              <input
                id="site-radius-range"
                type="range"
                min={20}
                max={1000}
                step={10}
                value={Math.max(20, Math.min(1000, radiusNumber))}
                onChange={(e) => setForm({ ...form, radiusMeters: e.target.value })}
                className="mt-3 w-full accent-brand-600"
                aria-label="Ajustar raio da cerca"
              />
              <div className="mt-1 flex items-center gap-2">
                <Input
                  id="site-radius"
                  type="number"
                  inputMode="numeric"
                  min={20}
                  max={5000}
                  step={10}
                  value={form.radiusMeters}
                  onChange={(e) => setForm({ ...form, radiusMeters: e.target.value })}
                  className="h-10 w-28 bg-white"
                />
                <span className="text-xs text-slate-500">metros (mínimo 20, máximo 5000)</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Dica: o GPS do celular costuma variar de 10 a 50 metros. Para prédios, use raios entre 80 e 150 m; para
                locais abertos maiores, 200 a 500 m. Leituras com precisão pior que 300 m são descartadas.
              </p>
            </div>

            {editingId ? (
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-300 bg-white px-3.5 py-3">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="mt-0.5 size-5 rounded border-slate-400 accent-brand-600"
                />
                <span className="text-sm text-slate-700">
                  Local ativo
                  <span className="block text-xs text-slate-500">Desative para ignorar este local sem excluí-lo.</span>
                </span>
              </label>
            ) : null}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" onClick={closeForm} disabled={saving}>
                Cancelar
              </Button>
              <Button type="submit" loading={saving}>
                {!saving ? <MapPin className="size-4" /> : null}
                {editingId ? "Salvar local" : "Cadastrar local"}
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Lista de locais */}
      {sites.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-slate-300 bg-white px-4 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-lg border border-dashed border-slate-300 text-slate-400">
            <MapPin className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-[1.35rem] leading-tight font-semibold text-slate-950">
            Nenhum local cadastrado
          </h2>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
            Cadastre onde a equipe trabalha para o sistema confirmar que o ponto foi registrado no lugar certo.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {sites.map((site) => {
            const busy = busyId === site.id;
            return (
              <li
                key={site.id}
                className={`overflow-hidden rounded-lg border border-slate-300 bg-white ${busy ? "opacity-70" : ""} ${
                  site.active ? "border-t-[3px] border-t-slate-900" : ""
                }`}
              >
                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center rounded-md border ${
                          site.active
                            ? "border-slate-900 bg-slate-900 text-brand-300"
                            : "border-slate-300 bg-[#f7f4ee] text-slate-400"
                        }`}
                      >
                        <MapPin className="size-4.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-display text-[1.2rem] leading-tight font-semibold text-slate-950">
                          {site.name}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                          {site.address || "Sem endereço informado"}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge tone={site.active ? "success" : "neutral"}>{site.active ? "Ativo" : "Inativo"}</Badge>
                      {site.linkedEmployees > 0 ? (
                        <Badge tone="info">
                          <Users className="size-3" /> {site.linkedEmployees}{" "}
                          {site.linkedEmployees === 1 ? "pessoa" : "pessoas"}
                        </Badge>
                      ) : null}
                    </div>
                  </div>

                  <dl className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-slate-300 bg-slate-300 text-xs">
                    <div className="bg-[#f7f4ee] px-2.5 py-2">
                      <dt className="font-mono text-[9px] font-semibold tracking-[0.1em] text-slate-500 uppercase">
                        Raio
                      </dt>
                      <dd className="mt-0.5 font-mono font-bold text-slate-900">{site.radiusMeters} m</dd>
                    </div>
                    <div className="bg-[#f7f4ee] px-2.5 py-2">
                      <dt className="font-mono text-[9px] font-semibold tracking-[0.1em] text-slate-500 uppercase">
                        Latitude
                      </dt>
                      <dd className="mt-0.5 font-mono text-[10.5px] text-slate-800">{formatCoord(site.latitude)}</dd>
                    </div>
                    <div className="bg-[#f7f4ee] px-2.5 py-2">
                      <dt className="font-mono text-[9px] font-semibold tracking-[0.1em] text-slate-500 uppercase">
                        Longitude
                      </dt>
                      <dd className="mt-0.5 font-mono text-[10.5px] text-slate-800">{formatCoord(site.longitude)}</dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    <Button variant="secondary" size="sm" disabled={busy} onClick={() => openEdit(site)}>
                      <Pencil className="size-3.5" /> Editar
                    </Button>
                    <Button variant="ghost" size="sm" disabled={busy} onClick={() => void toggleActive(site)}>
                      <Power className="size-3.5" /> {site.active ? "Desativar" : "Ativar"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void removeSite(site)}
                      className="text-red-700 hover:bg-red-50 hover:text-red-800"
                    >
                      <Trash2 className="size-3.5" /> Excluir
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="flex items-start gap-2 border-t border-slate-300 pt-4 text-xs leading-relaxed text-slate-500">
        <Crosshair className="mt-0.5 size-4 shrink-0 text-brand-600" />
        <span>
          O cálculo de distância usa a fórmula de Haversine no servidor, com os dados de GPS enviados pelo celular no
          momento da marcação. Nenhum rastreamento contínuo é feito: a localização é pedida só quando o funcionário
          registra o ponto. Para vincular alguém a uma sede, abra{" "}
          <Link href="/admin/funcionarios" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
            Funcionários
          </Link>{" "}
          → Editar → Sede / local de trabalho.
        </span>
      </p>
    </div>
  );
}
