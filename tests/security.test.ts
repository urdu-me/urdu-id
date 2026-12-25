import { beforeEach, describe, expect, it } from "vitest";
import {
  computeRecordHash,
  consumeTokenNonce,
  createSignedToken,
  csvCell,
  generateJoinCode,
  JOIN_CODE_LENGTH,
  normalizeJoinCode,
  resetTokenNonceStore,
  toCsv,
  verifySignedToken,
} from "@/lib/security";

const USER = "user-123";

describe("desafio assinado (HMAC)", () => {
  beforeEach(() => resetTokenNonceStore());

  it("valida um token legítimo para o mesmo usuário e finalidade", () => {
    const token = createSignedToken("face-punch", USER, 90);
    const result = verifySignedToken("face-punch", USER, token);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.u).toBe(USER);
      expect(result.payload.p).toBe("face-punch");
    }
  });

  it("rejeita token de outro usuário e token adulterado", () => {
    const token = createSignedToken("face-punch", USER, 90);
    expect(verifySignedToken("face-punch", "outro-usuario", token).ok).toBe(false);

    const [body, sig] = token.split(".");
    const forgedBody = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString("utf8")), u: "outro-usuario" }),
    ).toString("base64url");
    expect(verifySignedToken("face-punch", "outro-usuario", `${forgedBody}.${sig}`).ok).toBe(false);
    expect(verifySignedToken("face-punch", USER, `${token}x`).ok).toBe(false);
    expect(verifySignedToken("face-punch", USER, "sem-ponto").ok).toBe(false);
  });

  it("rejeita token expirado", () => {
    const expired = createSignedToken("face-punch", USER, -10);
    const result = verifySignedToken("face-punch", USER, expired);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("expirado");
  });

  it("rejeita finalidade diferente", () => {
    const token = createSignedToken("face-punch", USER, 90);
    // @ts-expect-error — simula uso indevido de propósito no futuro
    const result = verifySignedToken("outro-fluxo", USER, token);
    expect(result.ok).toBe(false);
  });

  it("nonce só pode ser consumido uma vez", () => {
    const token = createSignedToken("face-punch", USER, 90);
    const first = verifySignedToken("face-punch", USER, token);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(consumeTokenNonce(first.payload)).toBe(true);
    expect(consumeTokenNonce(first.payload)).toBe(false);

    // Outro token tem outro nonce e é aceito.
    const second = verifySignedToken("face-punch", USER, createSignedToken("face-punch", USER, 90));
    expect(second.ok).toBe(true);
    if (second.ok) expect(consumeTokenNonce(second.payload)).toBe(true);
  });
});

describe("código de convite", () => {
  it("gera 8 caracteres do alfabeto permitido, sem ambíguos", () => {
    for (let i = 0; i < 25; i++) {
      const code = generateJoinCode();
      expect(code).toHaveLength(JOIN_CODE_LENGTH);
      expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]+$/);
      expect(code).not.toMatch(/[01OIL]/);
    }
  });

  it("normaliza entrada do usuário (maiúsculas, sem separadores, corta em 8)", () => {
    expect(normalizeJoinCode(" abcd-2345 ")).toBe("ABCD2345");
    expect(normalizeJoinCode("abcd 2345 extra")).toBe("ABCD2345");
    expect(normalizeJoinCode("")).toBe("");
  });
});

describe("hash encadeado dos registros", () => {
  const base = {
    prevHash: null,
    orgId: "org-1",
    userId: USER,
    type: "entrada" as const,
    recordedAt: new Date("2026-01-15T12:00:00.000Z"),
    latitude: -23.55052,
    longitude: -46.633308,
    faceScore: 0.34567,
  };

  it("é determinístico (SHA-256 em hex)", () => {
    const a = computeRecordHash(base);
    const b = computeRecordHash({ ...base });
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it("muda com o hash anterior, horário, tipo, coordenadas ou score", () => {
    const original = computeRecordHash(base);
    expect(computeRecordHash({ ...base, prevHash: "abc" })).not.toBe(original);
    expect(computeRecordHash({ ...base, recordedAt: new Date("2026-01-15T12:00:01.000Z") })).not.toBe(original);
    expect(computeRecordHash({ ...base, type: "saida" })).not.toBe(original);
    expect(computeRecordHash({ ...base, latitude: -23.56 })).not.toBe(original);
    expect(computeRecordHash({ ...base, faceScore: 0.4 })).not.toBe(original);
    expect(computeRecordHash({ ...base, latitude: null, longitude: null })).not.toBe(original);
  });

  it("forma uma corrente: alterar um elo quebra todos os seguintes", () => {
    const h1 = computeRecordHash(base);
    const h2 = computeRecordHash({ ...base, prevHash: h1, type: "saida", recordedAt: new Date("2026-01-15T18:00:00.000Z") });
    const h2Tampered = computeRecordHash({
      ...base,
      prevHash: "outro-hash",
      type: "saida",
      recordedAt: new Date("2026-01-15T18:00:00.000Z"),
    });
    expect(h2).not.toBe(h2Tampered);
  });
});

describe("CSV seguro para Excel pt-BR", () => {
  it("neutraliza injeção de fórmulas", () => {
    expect(csvCell("=SOMA(A1:A10)")).toBe("'=SOMA(A1:A10)");
    expect(csvCell("+5511999999999")).toBe("'+5511999999999");
    expect(csvCell("-1+1")).toBe("'-1+1");
    expect(csvCell("@risco")).toBe("'@risco");
    expect(csvCell("texto normal")).toBe("texto normal");
  });

  it("escapa aspas, ponto e vírgula e quebras de linha", () => {
    expect(csvCell("Silva; Maria")).toBe('"Silva; Maria"');
    expect(csvCell('João "Joca"')).toBe('"João ""Joca"""');
    expect(csvCell("linha1\nlinha2")).toBe('"linha1\nlinha2"');
  });

  it("representa vazios e booleanos", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(0)).toBe("0");
    expect(csvCell(false)).toBe("false");
  });

  it("monta o CSV com separador ;, aspas e BOM UTF-8", () => {
    const csv = toCsv([
      ["Nome", "Observação"],
      ["Ana =)", "=perigoso; \"aspas\""],
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines[0]).toBe("Nome;Observação");
    expect(lines[1]).toBe('Ana =);"\'=perigoso; ""aspas"""');
  });
});
