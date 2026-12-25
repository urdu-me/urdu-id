import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { PunchType } from "@/db/app-schema";

const TOKEN_SECRET = process.env.BETTER_AUTH_SECRET ?? "dev-secret-nao-use-em-producao";

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export type SignedPurpose = "face-punch";

export type TokenPayload = {
  /** finalidade (impede usar um token de um fluxo em outro) */
  p: SignedPurpose;
  /** usuário ao qual o desafio pertence */
  u: string;
  /** expiração em segundos epoch */
  e: number;
  /** nonce aleatório */
  n: string;
};

/**
 * Cria um desafio assinado (HMAC-SHA256) com validade curta.
 * Usado para garantir que o descritor facial foi enviado logo após um
 * desafio emitido pelo servidor para aquele usuário, mitigando replay.
 */
export function createSignedToken(purpose: SignedPurpose, userId: string, ttlSeconds = 90): string {
  const payload: TokenPayload = {
    p: purpose,
    u: userId,
    e: Math.floor(Date.now() / 1000) + ttlSeconds,
    n: randomBytes(12).toString("hex"),
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySignedToken(
  purpose: SignedPurpose,
  userId: string,
  token: string,
): { ok: true; payload: TokenPayload } | { ok: false; reason: "formato" | "assinatura" | "expirado" | "finalidade" | "usuario" } {
  const parts = token.split(".");
  if (parts.length !== 2) return { ok: false, reason: "formato" };
  const [body, sig] = parts;

  const expected = createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: "assinatura" };
  }

  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
  } catch {
    return { ok: false, reason: "formato" };
  }

  if (payload.p !== purpose) return { ok: false, reason: "finalidade" };
  if (payload.u !== userId) return { ok: false, reason: "usuario" };
  if (typeof payload.e !== "number" || payload.e < Math.floor(Date.now() / 1000)) {
    return { ok: false, reason: "expirado" };
  }
  return { ok: true, payload };
}

const globalNonceStore = globalThis as unknown as {
  __pontoUsedTokenNonces?: Map<string, number>;
};
const usedTokenNonces: Map<string, number> = (globalNonceStore.__pontoUsedTokenNonces ??= new Map());

/**
 * Marca o nonce do token como utilizado (uso único dentro da validade).
 * Em memória: suficiente para instância única; em cluster usar Redis/DB.
 */
export function consumeTokenNonce(payload: TokenPayload): boolean {
  const now = Date.now();
  if (usedTokenNonces.size > 5000) {
    for (const [nonce, expiresAt] of usedTokenNonces) {
      if (expiresAt <= now) usedTokenNonces.delete(nonce);
    }
  }
  if (usedTokenNonces.has(payload.n)) return false;
  usedTokenNonces.set(payload.n, payload.e * 1000);
  return true;
}

/** Para testes. */
export function resetTokenNonceStore() {
  usedTokenNonces.clear();
}

/* ------------------------------ Código de convite ------------------------------ */

/** Alfabeto sem caracteres ambíguos (0/O, 1/I/L). */
const JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const JOIN_CODE_LENGTH = 8;

export function generateJoinCode(): string {
  let code = "";
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) {
    code += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeJoinCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, JOIN_CODE_LENGTH);
}

/* ---------------------------------- Rede ---------------------------------- */

export function getClientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    return first || null;
  }
  return headers.get("x-real-ip") ?? headers.get("cf-connecting-ip") ?? null;
}

/* ------------------------- Integridade dos registros ------------------------- */

export type RecordHashInput = {
  prevHash: string | null;
  orgId: string;
  userId: string;
  type: PunchType;
  recordedAt: Date;
  latitude: number | null;
  longitude: number | null;
  faceScore: number;
};

/**
 * Hash encadeado por funcionário: qualquer alteração em um registro quebra a
 * cadeia dos seguintes. O hash não inclui campos editáveis (observação etc.).
 */
export function computeRecordHash(input: RecordHashInput): string {
  const canonical = [
    input.prevHash ?? "GENESIS",
    input.orgId,
    input.userId,
    input.type,
    input.recordedAt.toISOString(),
    input.latitude === null ? "" : input.latitude.toFixed(6),
    input.longitude === null ? "" : input.longitude.toFixed(6),
    input.faceScore.toFixed(4),
  ].join("|");
  return createHash("sha256").update(canonical).digest("hex");
}

/* ----------------------------------- CSV ---------------------------------- */

/** Escapa uma célula de CSV (separador `;`, compatível com Excel pt-BR). */
export function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  // Previne injeção de fórmulas no Excel/LibreOffice (CSV injection).
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[";\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>): string {
  const body = rows.map((row) => row.map(csvCell).join(";")).join("\r\n");
  return `\uFEFF${body}\r\n`;
}
