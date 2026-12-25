import { describe, expect, it } from "vitest";
import {
  createOrgSchema,
  faceEnrollSchema,
  firstIssueMessage,
  joinOrgSchema,
  orgSettingsSchema,
  punchSchema,
  updateEmployeeSchema,
  workSiteSchema,
} from "@/lib/validation";

const DESCRIPTOR = Array.from({ length: 128 }, (_, i) => (i === 0 ? 0.5 : Math.sin(i) * 0.05));

describe("schemas de empresa", () => {
  it("aceita criar empresa com e sem fuso", () => {
    expect(createOrgSchema.safeParse({ name: "Padaria Estrela" }).success).toBe(true);
    expect(createOrgSchema.safeParse({ name: "Padaria Estrela", timezone: "America/Bahia" }).success).toBe(true);
    expect(createOrgSchema.safeParse({ name: "P", timezone: "America/Bahia" }).success).toBe(false);
    expect(createOrgSchema.safeParse({ name: "Padaria", timezone: "Marte/Olympus" }).success).toBe(false);
  });

  it("valida o código de entrada (4 a 20 caracteres, com trim)", () => {
    expect(joinOrgSchema.safeParse({ code: "  abcd2345 " }).success).toBe(true);
    expect(joinOrgSchema.safeParse({ code: "abc" }).success).toBe(false);
    expect(joinOrgSchema.safeParse({ code: "abcd2345", employeeCode: "" }).data?.employeeCode).toBeNull();
  });

  it("exige política de cerca válida nas configurações", () => {
    const base = { name: "Empresa X", timezone: "America/Sao_Paulo" };
    expect(orgSettingsSchema.safeParse({ ...base, geofencePolicy: "alerta" }).success).toBe(true);
    expect(orgSettingsSchema.safeParse({ ...base, geofencePolicy: "bloqueio" }).success).toBe(true);
    expect(orgSettingsSchema.safeParse({ ...base, geofencePolicy: "livre" }).success).toBe(true);
    expect(orgSettingsSchema.safeParse({ ...base, geofencePolicy: "inventada" }).success).toBe(false);
  });
});

describe("schema de local de trabalho", () => {
  const site = { name: "Matriz", latitude: -23.55, longitude: -46.63, radiusMeters: 100 };

  it("aceita local válido e aplica padrões", () => {
    const parsed = workSiteSchema.safeParse(site);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.address).toBeUndefined();
      expect(parsed.data.active).toBeUndefined();
    }
  });

  it("rejeita raio fora dos limites e coordenadas inválidas", () => {
    expect(workSiteSchema.safeParse({ ...site, radiusMeters: 10 }).success).toBe(false);
    expect(workSiteSchema.safeParse({ ...site, radiusMeters: 5001 }).success).toBe(false);
    expect(workSiteSchema.safeParse({ ...site, radiusMeters: 100.5 }).success).toBe(false);
    expect(workSiteSchema.safeParse({ ...site, latitude: -91 }).success).toBe(false);
    expect(workSiteSchema.safeParse({ ...site, longitude: 181 }).success).toBe(false);
  });
});

describe("schema de atualização de funcionário", () => {
  it("permite atualização parcial", () => {
    const parsed = updateEmployeeSchema.safeParse({ position: "Caixa" });
    expect(parsed.success).toBe(true);
    expect(updateEmployeeSchema.safeParse({ active: false }).success).toBe(true);
    expect(updateEmployeeSchema.safeParse({}).success).toBe(true);
  });

  it("não aceita papel owner e transforma texto vazio em null", () => {
    expect(updateEmployeeSchema.safeParse({ role: "owner" }).success).toBe(false);
    const parsed = updateEmployeeSchema.safeParse({ position: "  ", employeeCode: "" });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.position).toBeNull();
      expect(parsed.data.employeeCode).toBeNull();
    }
  });

  it("aceita sede válida ou nula (limpar vínculo) e rejeita id inválido", () => {
    const siteId = "123e4567-e89b-42d3-a456-426614174000";
    const withSite = updateEmployeeSchema.safeParse({ workSiteId: siteId });
    expect(withSite.success).toBe(true);
    if (withSite.success) expect(withSite.data.workSiteId).toBe(siteId);

    const cleared = updateEmployeeSchema.safeParse({ workSiteId: null });
    expect(cleared.success).toBe(true);
    if (cleared.success) expect(cleared.data.workSiteId).toBeNull();

    const untouched = updateEmployeeSchema.safeParse({ position: "Caixa" });
    expect(untouched.success).toBe(true);
    if (untouched.success) expect(untouched.data.workSiteId).toBeUndefined();

    expect(updateEmployeeSchema.safeParse({ workSiteId: "matriz" }).success).toBe(false);
    expect(updateEmployeeSchema.safeParse({ workSiteId: "" }).success).toBe(false);
  });
});

describe("schema de cadastro facial", () => {
  it("exige consentimento explícito e versão do termo", () => {
    expect(faceEnrollSchema.safeParse({ descriptors: [DESCRIPTOR], consent: true, consentVersion: "2026-01" }).success).toBe(true);
    expect(faceEnrollSchema.safeParse({ descriptors: [DESCRIPTOR], consent: false, consentVersion: "2026-01" }).success).toBe(false);
    expect(faceEnrollSchema.safeParse({ descriptors: [DESCRIPTOR], consent: true }).success).toBe(false);
  });

  it("limita a 3 capturas", () => {
    expect(
      faceEnrollSchema.safeParse({ descriptors: [DESCRIPTOR, DESCRIPTOR, DESCRIPTOR, DESCRIPTOR], consent: true, consentVersion: "x" })
        .success,
    ).toBe(false);
  });

  it("aceita mapas geométricos opcionais (até 3)", () => {
    const GEO = Array.from({ length: 136 }, (_, i) => (i === 0 ? 0.5 : 0.01));
    expect(
      faceEnrollSchema.safeParse({ descriptors: [DESCRIPTOR], geometries: [GEO], consent: true, consentVersion: "2026-01" }).success,
    ).toBe(true);
    expect(
      faceEnrollSchema.safeParse({ descriptors: [DESCRIPTOR], geometries: [], consent: true, consentVersion: "2026-01" }).success,
    ).toBe(false);
    expect(
      faceEnrollSchema.safeParse({ descriptors: [DESCRIPTOR], geometries: [GEO, GEO, GEO, GEO], consent: true, consentVersion: "2026-01" })
        .success,
    ).toBe(false);
  });

  it("retorna a primeira mensagem legível em português", () => {
    const parsed = faceEnrollSchema.safeParse({ descriptors: [], consent: true, consentVersion: "2026-01" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(firstIssueMessage(parsed.error)).toBe("Envie ao menos uma captura");
    }
  });
});

describe("schema de marcação de ponto", () => {
  const base = {
    challenge: "token-assinado-aqui",
    descriptor: DESCRIPTOR,
    liveness: { method: "blink", passed: true, frames: 12 },
  };

  it("aceita marcação mínima e completa", () => {
    expect(punchSchema.safeParse(base).success).toBe(true);
    const full = punchSchema.safeParse({
      ...base,
      type: "entrada",
      location: { latitude: -23.55, longitude: -46.63, accuracyMeters: 12 },
      clientTime: new Date().toISOString(),
    });
    expect(full.success).toBe(true);
  });

  it("aceita localização nula e tipo omitido (servidor decide)", () => {
    const parsed = punchSchema.safeParse({ ...base, location: null });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.type).toBeUndefined();
      expect(parsed.data.location).toBeNull();
    }
  });

  it("aceita mapa geométrico opcional na marcação", () => {
    const geometry = Array.from({ length: 136 }, (_, i) => (i === 0 ? 0.5 : 0.01));
    expect(punchSchema.safeParse({ ...base, geometry }).success).toBe(true);
    expect(punchSchema.safeParse({ ...base, geometry: new Array(400).fill(0) }).success).toBe(false);
  });

  it("rejeita método de vivacidade diferente, tipo inválido e data inválida", () => {
    expect(punchSchema.safeParse({ ...base, liveness: { method: "foto", passed: true } }).success).toBe(false);
    expect(punchSchema.safeParse({ ...base, type: "pausa" }).success).toBe(false);
    expect(punchSchema.safeParse({ ...base, clientTime: "ontem" }).success).toBe(false);
    expect(punchSchema.safeParse({ ...base, challenge: "curto" }).success).toBe(false);
    expect(punchSchema.safeParse({ ...base, location: { latitude: 100, longitude: 0 } }).success).toBe(false);
  });
});
