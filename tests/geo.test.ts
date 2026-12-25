import { describe, expect, it } from "vitest";
import { evaluateLocation, haversineMeters, isValidLatLng, type GeofenceSite } from "@/lib/geo";

const SP = { latitude: -23.55052, longitude: -46.633308 };
const site: GeofenceSite = { ...SP, id: "site-1", radiusMeters: 100 };

describe("haversineMeters", () => {
  it("retorna 0 para o mesmo ponto", () => {
    expect(haversineMeters(SP, SP)).toBe(0);
  });

  it("calcula a distância aproximada entre São Paulo e Rio de Janeiro (~357 km)", () => {
    const rio = { latitude: -22.906847, longitude: -43.172896 };
    const km = haversineMeters(SP, rio) / 1000;
    expect(km).toBeGreaterThan(350);
    expect(km).toBeLessThan(365);
  });

  it("aproxima 1 grau de latitude por ~111 km", () => {
    const north = { latitude: SP.latitude + 1, longitude: SP.longitude };
    const km = haversineMeters(SP, north) / 1000;
    expect(km).toBeGreaterThan(110.5);
    expect(km).toBeLessThan(111.5);
  });
});

describe("isValidLatLng", () => {
  it("aceita coordenadas válidas e rejeita valores fora do intervalo", () => {
    expect(isValidLatLng(SP)).toBe(true);
    expect(isValidLatLng({ latitude: 91, longitude: 0 })).toBe(false);
    expect(isValidLatLng({ latitude: 0, longitude: 181 })).toBe(false);
    expect(isValidLatLng({ latitude: Number.NaN, longitude: 0 })).toBe(false);
    expect(isValidLatLng(null)).toBe(false);
  });
});

describe("evaluateLocation", () => {
  it("não aplica cerca quando não há locais ativos", () => {
    const result = evaluateLocation({
      location: null,
      sites: [],
      policy: "bloqueio",
    });
    expect(result).toMatchObject({ status: "sem_local_cadastrado", allowed: true, workSiteId: null, flags: [] });
  });

  it("considera dentro quando a distância é menor que o raio", () => {
    const near = { latitude: SP.latitude + 0.0005, longitude: SP.longitude }; // ~55 m
    const result = evaluateLocation({ location: near, sites: [site], policy: "bloqueio" });
    expect(result.status).toBe("dentro");
    expect(result.allowed).toBe(true);
    expect(result.workSiteId).toBe("site-1");
    expect(result.distanceMeters).toBeGreaterThan(50);
    expect(result.distanceMeters).toBeLessThan(60);
    expect(result.flags).toEqual([]);
  });

  it("escolhe o local mais próximo entre vários", () => {
    const other: GeofenceSite = { latitude: SP.latitude + 0.02, longitude: SP.longitude, id: "site-2", radiusMeters: 500 };
    const atOther = { latitude: other.latitude, longitude: other.longitude };
    const result = evaluateLocation({ location: atOther, sites: [site, other], policy: "alerta" });
    expect(result.status).toBe("dentro");
    expect(result.workSiteId).toBe("site-2");
  });

  it("com sede vinculada, avalia só a lista restrita e ignora os demais locais", () => {
    const other: GeofenceSite = { latitude: SP.latitude + 0.02, longitude: SP.longitude, id: "site-2", radiusMeters: 500 };
    const atOther = { latitude: other.latitude, longitude: other.longitude };
    // Funcionário está fisicamente na sede 2, mas só pode registrar na sede 1 (vínculo do perfil).
    const result = evaluateLocation({ location: atOther, sites: [site], policy: "alerta" });
    expect(result.status).toBe("fora");
    expect(result.workSiteId).toBeNull();
    expect(result.flags).toContain("fora_da_area");

    // Sem sede fixa, a mesma posição é aceita na sede 2 (lista completa de locais ativos).
    const free = evaluateLocation({ location: atOther, sites: [site, other], policy: "alerta" });
    expect(free.status).toBe("dentro");
    expect(free.workSiteId).toBe("site-2");
  });

  it("usa a precisão informada como tolerância, limitada a 30 m", () => {
    const justOutside = { latitude: SP.latitude + 0.0013, longitude: SP.longitude }; // ~144 m
    // ~144 m > 100 m + 30 m (mesmo com precisão de 250 m, a tolerância é limitada a 30 m) → fora
    const capped = evaluateLocation({
      location: { ...justOutside, accuracyMeters: 250 },
      sites: [site],
      policy: "alerta",
    });
    expect(capped.status).toBe("fora");

    // ~120 m com precisão de 25 m → dentro (100 + 25 = 125)
    const withinTolerance = { latitude: SP.latitude + 0.00108, longitude: SP.longitude }; // ~120 m
    const inside = evaluateLocation({
      location: { ...withinTolerance, accuracyMeters: 25 },
      sites: [site],
      policy: "alerta",
    });
    expect(inside.status).toBe("dentro");
    expect(inside.allowed).toBe(true);
  });

  it("política alerta registra fora da área com flag e permite", () => {
    const far = { latitude: SP.latitude + 0.01, longitude: SP.longitude }; // ~1,1 km
    const result = evaluateLocation({ location: far, sites: [site], policy: "alerta" });
    expect(result.status).toBe("fora");
    expect(result.allowed).toBe(true);
    expect(result.workSiteId).toBeNull();
    expect(result.flags).toContain("fora_da_area");
    expect(result.distanceMeters).toBeGreaterThan(1000);
  });

  it("política bloqueio recusa fora da área", () => {
    const far = { latitude: SP.latitude + 0.01, longitude: SP.longitude };
    const result = evaluateLocation({ location: far, sites: [site], policy: "bloqueio" });
    expect(result.status).toBe("fora");
    expect(result.allowed).toBe(false);
    expect(result.flags).not.toContain("fora_da_area");
  });

  it("política livre nunca bloqueia nem sinaliza", () => {
    const far = { latitude: SP.latitude + 0.01, longitude: SP.longitude };
    const result = evaluateLocation({ location: far, sites: [site], policy: "livre" });
    expect(result.status).toBe("fora");
    expect(result.allowed).toBe(true);
    expect(result.flags).toEqual([]);
  });

  it("sem localização: alerta permite com status sem_localizacao; bloqueio recusa", () => {
    const alerta = evaluateLocation({ location: null, sites: [site], policy: "alerta" });
    expect(alerta).toMatchObject({ status: "sem_localizacao", allowed: true });
    expect(alerta.flags).toEqual([]);

    const bloqueio = evaluateLocation({ location: null, sites: [site], policy: "bloqueio" });
    expect(bloqueio).toMatchObject({ status: "sem_localizacao", allowed: false });
  });

  it("descarta leitura com precisão pior que 300 m e sinaliza precisao_baixa", () => {
    const exact = { ...SP, accuracyMeters: 650 };
    const alerta = evaluateLocation({ location: exact, sites: [site], policy: "alerta" });
    expect(alerta.status).toBe("sem_localizacao");
    expect(alerta.allowed).toBe(true);
    expect(alerta.flags).toContain("precisao_baixa");
    expect(alerta.distanceMeters).toBeNull();

    const bloqueio = evaluateLocation({ location: exact, sites: [site], policy: "bloqueio" });
    expect(bloqueio.status).toBe("sem_localizacao");
    expect(bloqueio.allowed).toBe(false);
    expect(bloqueio.flags).toContain("precisao_baixa");
  });

  it("ignora coordenadas inválidas recebidas", () => {
    const result = evaluateLocation({
      location: { latitude: 999, longitude: 0 },
      sites: [site],
      policy: "bloqueio",
    });
    expect(result.status).toBe("sem_localizacao");
    expect(result.allowed).toBe(false);
  });
});
