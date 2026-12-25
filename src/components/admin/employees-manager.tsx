"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  CircleAlert,
  MapPin,
  Pencil,
  ScanFace,
  Search,
  ShieldCheck,
  UserCheck,
  UserRound,
  UserX,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldHint, Input, Label, Select } from "@/components/ui/form";
import type { MemberRole } from "@/db/app-schema";
import { ROLE_LABELS } from "@/lib/constants";
import { cn, initials } from "@/lib/utils";

export type SiteOption = {
  id: string;
  name: string;
  active: boolean;
};

export type EmployeeRow = {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: MemberRole;
  active: boolean;
  employeeCode: string | null;
  position: string | null;
  department: string | null;
  /** Sede/local vinculado; nulo = pode registrar em qualquer local ativo. */
  workSiteId: string | null;
  faceSamples: number;
  joinedAt: string;
};

const ROLE_TONE: Record<MemberRole, "brand" | "info" | "neutral"> = {
  owner: "brand",
  admin: "info",
  employee: "neutral",
};

const ROLE_ORDER: Record<MemberRole, number> = { owner: 0, admin: 1, employee: 2 };

function formatJoined(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(new Date(iso));
}

export function EmployeesManager({
  employees,
  sites,
  currentUserId,
  viewerRole,
}: {
  employees: EmployeeRow[];
  sites: SiteOption[];
  currentUserId: string;
  viewerRole: MemberRole;
}) {
  const router = useRouter();
  const isOwner = viewerRole === "owner";

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"todos" | "owner" | "admin" | "employee">("todos");
  const [siteFilter, setSiteFilter] = useState<string>("todos");
  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const sorted = useMemo(
    () =>
      [...employees].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        if (a.role !== b.role) return ROLE_ORDER[a.role] - ROLE_ORDER[b.role];
        return a.name.localeCompare(b.name, "pt-BR");
      }),
    [employees],
  );

  const siteById = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sorted.filter((e) => {
      if (roleFilter !== "todos" && e.role !== roleFilter) return false;
      if (siteFilter === "sem" && e.workSiteId) return false;
      if (siteFilter !== "todos" && siteFilter !== "sem" && e.workSiteId !== siteFilter) return false;
      if (!q) return true;
      const siteName = e.workSiteId ? (siteById.get(e.workSiteId)?.name ?? "") : "";
      return [e.name, e.email, e.employeeCode ?? "", e.position ?? "", e.department ?? "", siteName]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [sorted, query, roleFilter, siteFilter, siteById]);

  const activeCount = employees.filter((e) => e.active).length;
  const pendingFace = employees.filter((e) => e.active && e.faceSamples === 0).length;
  const withoutFace = employees.filter((e) => e.faceSamples === 0).length;

  // Permissões espelham as regras do servidor (PATCH /api/admin/funcionarios/[id]).
  function canEdit(target: EmployeeRow) {
    if (target.role === "owner") return false;
    if (isOwner) return true;
    return target.role === "employee";
  }
  function canChangeRole(target: EmployeeRow) {
    return isOwner && target.userId !== currentUserId && target.role !== "owner";
  }
  function canToggleActive(target: EmployeeRow) {
    if (target.userId === currentUserId || target.role === "owner") return false;
    return isOwner || target.role === "employee";
  }
  function canResetFace(target: EmployeeRow) {
    if (target.userId === currentUserId || target.faceSamples === 0) return false;
    return isOwner || target.role === "employee";
  }

  async function toggleActive(target: EmployeeRow) {
    const next = !target.active;
    const message = next
      ? `Reativar o acesso de ${target.name}?`
      : `Desativar ${target.name}? As sessões abertas serão encerradas e o acesso ficará bloqueado.`;
    if (!window.confirm(message)) return;

    setBusyId(target.id);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch(`/api/admin/funcionarios/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível atualizar o acesso.");
        return;
      }
      setInfo(next ? `${target.name} foi reativado(a).` : `${target.name} foi desativado(a).`);
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor. Tente novamente.");
    } finally {
      setBusyId(null);
    }
  }

  async function resetFace(target: EmployeeRow) {
    if (
      !window.confirm(
        `Apagar os dados faciais de ${target.name}? A pessoa precisará cadastrar o rosto novamente para registrar o ponto.`,
      )
    ) {
      return;
    }
    setBusyId(target.id);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch(`/api/admin/funcionarios/${target.id}/rosto`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível redefinir o rosto.");
        return;
      }
      setInfo(`Dados faciais de ${target.name} apagados. O próximo registro exigirá novo cadastro facial.`);
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor. Tente novamente.");
    } finally {
      setBusyId(null);
    }
  }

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

      {/* Filtros */}
      <div className="rounded-lg border border-slate-300 bg-white p-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Buscar por nome, e-mail, cargo ou matrícula"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-10"
              aria-label="Buscar funcionários"
            />
          </div>
          <Select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
            className="sm:w-48"
            aria-label="Filtrar por papel"
          >
            <option value="todos">Todos os papéis</option>
            <option value="owner">Donos</option>
            <option value="admin">Gestores</option>
            <option value="employee">Funcionários</option>
          </Select>
          {sites.length > 0 ? (
            <Select
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className="sm:w-48"
              aria-label="Filtrar por sede"
            >
              <option value="todos">Todas as sedes</option>
              <option value="sem">Sem sede fixa</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                  {site.active ? "" : " (inativa)"}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 pt-2.5 font-mono text-[9.5px] tracking-[0.05em] text-slate-500 uppercase">
          <span>
            <strong className="font-bold text-slate-900">{activeCount}</strong> ativo(s) de {employees.length}
          </span>
          <span className={cn(pendingFace > 0 && "text-amber-700")}>
            <strong className="font-bold">{pendingFace}</strong> ativo(s) sem rosto cadastrado
          </span>
          {withoutFace > 0 ? <span>{withoutFace} sem biometria no total</span> : null}
        </p>
      </div>

      {/* Lista */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-slate-300 bg-white px-4 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-lg border border-dashed border-slate-300 text-slate-400">
            <UserRound className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-[1.35rem] leading-tight font-semibold text-slate-950">
            Nenhum funcionário encontrado
          </h2>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
            {query || roleFilter !== "todos"
              ? "Ajuste a busca ou o filtro de papel para ver mais pessoas."
              : "Compartilhe o código da empresa para o time entrar."}
          </p>
        </div>
      ) : (
        <ul className="overflow-hidden rounded-lg border border-slate-300 bg-slate-300">
          {filtered.map((person) => {
            const busy = busyId === person.id;
            const isSelf = person.userId === currentUserId;
            const site = person.workSiteId ? siteById.get(person.workSiteId) : null;
            return (
              <li
                key={person.id}
                className={cn(
                  "border-t border-slate-300 bg-white first:border-t-0",
                  !person.active && "bg-[#f7f4ee]",
                  busy && "opacity-70",
                )}
              >
                <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:px-5">
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-bold",
                      person.active
                        ? "border-slate-900 bg-slate-900 text-brand-50"
                        : "border-slate-300 bg-white text-slate-500",
                    )}
                  >
                    {initials(person.name)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="truncate text-sm font-semibold text-slate-950">{person.name}</p>
                      {isSelf ? <Badge tone="dark">Você</Badge> : null}
                      <Badge tone={ROLE_TONE[person.role]}>{ROLE_LABELS[person.role]}</Badge>
                      {!person.active ? <Badge tone="danger">Desativado</Badge> : null}
                    </div>
                    <p className="truncate text-xs text-slate-500">{person.email}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {person.faceSamples > 0 ? (
                        <Badge tone="success">
                          <BadgeCheck className="size-3" /> Rosto cadastrado
                        </Badge>
                      ) : (
                        <Badge tone={person.active ? "warning" : "neutral"}>
                          <CircleAlert className="size-3" /> Sem rosto
                        </Badge>
                      )}
                      {site ? (
                        <Badge tone={site.active ? "info" : "warning"}>
                          <MapPin className="size-3" /> {site.name}
                          {site.active ? "" : " · inativa"}
                        </Badge>
                      ) : person.workSiteId ? null : sites.length > 0 ? (
                        <Badge tone="neutral">
                          <MapPin className="size-3" /> Sem sede fixa
                        </Badge>
                      ) : null}
                      {person.position ? <Badge tone="neutral">{person.position}</Badge> : null}
                      {person.department ? <Badge tone="neutral">{person.department}</Badge> : null}
                      {person.employeeCode ? <Badge tone="neutral">Matrícula {person.employeeCode}</Badge> : null}
                    </div>

                    <p className="mt-2 font-mono text-[9px] tracking-[0.08em] text-slate-400 uppercase">
                      Na empresa desde {formatJoined(person.joinedAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 sm:flex-col sm:items-stretch">
                    {canEdit(person) ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          setEditing(person);
                          setError(null);
                        }}
                      >
                        <Pencil className="size-3.5" /> Editar
                      </Button>
                    ) : null}
                    {canToggleActive(person) ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={busy}
                        onClick={() => void toggleActive(person)}
                        className={person.active ? "text-red-700 hover:bg-red-50 hover:text-red-800" : undefined}
                      >
                        {!busy ? (
                          person.active ? (
                            <UserX className="size-3.5" />
                          ) : (
                            <UserCheck className="size-3.5" />
                          )
                        ) : null}
                        {person.active ? "Desativar" : "Reativar"}
                      </Button>
                    ) : null}
                    {canResetFace(person) ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={busy}
                        disabled={busy}
                        onClick={() => void resetFace(person)}
                        title="Apaga os modelos faciais para exigir novo cadastro"
                      >
                        {!busy ? <ScanFace className="size-3.5" /> : null} Redefinir rosto
                      </Button>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing ? (
        <EditEmployeeModal
          key={editing.id}
          employee={editing}
          sites={sites}
          canChangeRole={canChangeRole(editing)}
          canToggleActive={canToggleActive(editing)}
          onClose={() => setEditing(null)}
          onSaved={(name) => {
            setEditing(null);
            setInfo(`Dados de ${name} atualizados.`);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function EditEmployeeModal({
  employee,
  sites,
  canChangeRole,
  canToggleActive,
  onClose,
  onSaved,
}: {
  employee: EmployeeRow;
  sites: SiteOption[];
  canChangeRole: boolean;
  canToggleActive: boolean;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const [employeeCode, setEmployeeCode] = useState(employee.employeeCode ?? "");
  const [position, setPosition] = useState(employee.position ?? "");
  const [department, setDepartment] = useState(employee.department ?? "");
  const [workSiteId, setWorkSiteId] = useState(employee.workSiteId ?? "");
  const [role, setRole] = useState<"admin" | "employee">(employee.role === "admin" ? "admin" : "employee");
  const [active, setActive] = useState(employee.active);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);

    const payload: Record<string, unknown> = {
      employeeCode: employeeCode.trim() || null,
      position: position.trim() || null,
      department: department.trim() || null,
      workSiteId: workSiteId || null,
    };
    if (canChangeRole && role !== employee.role) payload.role = role;
    if (canToggleActive && active !== employee.active) payload.active = active;

    try {
      const res = await fetch(`/api/admin/funcionarios/${employee.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível salvar as alterações.");
        return;
      }
      onSaved(employee.name);
    } catch {
      setError("Não foi possível conectar ao servidor. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-employee-title"
        className="animate-rise max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-xl border-t-[3px] border-slate-900 bg-white shadow-[6px_6px_0_rgba(20,22,18,0.18)] sm:rounded-lg sm:border-2"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-300 bg-[#f7f4ee] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="eyebrow text-brand-700">Cadastro de funcionário</p>
            <h2
              id="edit-employee-title"
              className="mt-1 truncate font-display text-[1.4rem] leading-none font-semibold text-slate-950"
            >
              Editar {employee.name}
            </h2>
            <p className="mt-1 truncate text-xs text-slate-500">{employee.email}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-white hover:text-slate-950"
            aria-label="Fechar"
          >
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5 sm:px-6" noValidate>
          {error ? <Alert tone="error">{error}</Alert> : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="emp-position">Cargo</Label>
              <Input
                id="emp-position"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="Ex.: Atendente"
                maxLength={80}
                autoFocus
              />
            </Field>
            <Field>
              <Label htmlFor="emp-department">Setor</Label>
              <Input
                id="emp-department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Ex.: Loja Centro"
                maxLength={80}
              />
            </Field>
          </div>

          <Field>
            <Label htmlFor="emp-code">Matrícula</Label>
            <Input
              id="emp-code"
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              placeholder="Ex.: 0042"
              maxLength={30}
            />
            <FieldHint>Opcional. Aparece nos relatórios para facilitar a conferência da folha.</FieldHint>
          </Field>

          <Field>
            <Label htmlFor="emp-site">Sede / local de trabalho</Label>
            <Select id="emp-site" value={workSiteId} onChange={(e) => setWorkSiteId(e.target.value)}>
              <option value="">Sem sede fixa — qualquer local ativo da empresa</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                  {site.active ? "" : " (inativa)"}
                </option>
              ))}
            </Select>
            <FieldHint>
              {workSiteId
                ? "A pessoa só consegue registrar o ponto dentro da cerca deste local."
                : "Sem sede fixa, a pessoa pode registrar em qualquer local ativo da empresa. Para empresas com várias sedes, vincule cada pessoa à sede onde trabalha."}
            </FieldHint>
          </Field>

          {canChangeRole ? (
            <Field>
              <Label htmlFor="emp-role">Papel na empresa</Label>
              <Select
                id="emp-role"
                value={role}
                onChange={(e) => setRole(e.target.value as "admin" | "employee")}
              >
                <option value="employee">Funcionário(a) — registra ponto e vê o próprio histórico</option>
                <option value="admin">Gestor(a) — também gerencia equipe, locais e relatórios</option>
              </Select>
              <FieldHint>Só o dono da empresa pode promover ou rebaixar gestores.</FieldHint>
            </Field>
          ) : null}

          {canToggleActive ? (
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-300 bg-[#f7f4ee] p-3.5 transition hover:border-brand-500">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="mt-0.5 size-5 shrink-0 rounded border-slate-400 accent-brand-600"
              />
              <span className="text-sm leading-relaxed text-slate-700">
                <strong className="font-semibold text-slate-950">Acesso ativo</strong>
                <span className="block text-xs text-slate-500">
                  Ao desativar, o acesso e as sessões abertas são encerrados. O histórico de ponto é preservado.
                </span>
              </span>
            </label>
          ) : null}

          {!canChangeRole && !canToggleActive ? (
            <p className="flex items-start gap-2 border-l-2 border-brand-500 bg-brand-50/60 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" />
              Você pode atualizar os dados cadastrais desta pessoa. Papel e ativação seguem as regras de hierarquia da
              empresa.
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Salvar alterações
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
