import { NextResponse } from "next/server";
import type { MemberRole } from "@/db/app-schema";
import { rateLimit } from "./rate-limit";
import { getApiMemberContext, type MemberContext } from "./session";

const NO_STORE = { "Cache-Control": "no-store" };

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: NO_STORE });
}

export function jsonError(
  message: string,
  status = 400,
  extra?: Record<string, unknown>,
  headers?: Record<string, string>,
): NextResponse {
  return NextResponse.json({ error: message, ...extra }, { status, headers: { ...NO_STORE, ...headers } });
}

export async function readJson(request: Request): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  try {
    const data: unknown = await request.json();
    return { ok: true, data };
  } catch {
    return { ok: false, response: jsonError("Corpo da requisição inválido.", 400) };
  }
}

/** Verifica sessão + vínculo ativo com empresa + papel permitido (se informado). */
export async function requireApiMember(
  roles?: MemberRole[],
): Promise<{ ctx: MemberContext; error?: never } | { ctx?: never; error: NextResponse }> {
  const ctx = await getApiMemberContext();
  if (!ctx) {
    return { error: jsonError("Faça login para continuar.", 401) };
  }
  if (roles && !roles.includes(ctx.membership.role)) {
    return { error: jsonError("Você não tem permissão para esta ação.", 403) };
  }
  return { ctx };
}

/** Aplica limite por chave; devolve resposta 429 se excedido. */
export function enforceRateLimit(key: string, limit: number, windowMs = 60_000): NextResponse | null {
  const result = rateLimit(key, { limit, windowMs });
  if (result.ok) return null;
  const minutes = Math.ceil(result.retryAfterSeconds / 60);
  return jsonError(
    `Muitas tentativas. Aguarde ${minutes > 1 ? `${minutes} minutos` : `${result.retryAfterSeconds} segundos`} e tente novamente.`,
    429,
    undefined,
    { "Retry-After": String(result.retryAfterSeconds) },
  );
}
