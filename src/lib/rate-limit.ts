/**
 * Limitador de taxa simples em memória (fixed window).
 * Suficiente para validação em instância única; em produção com várias
 * instâncias, trocar por Redis/Upstash mantendo a mesma interface.
 */
type Bucket = { count: number; resetAt: number };

const globalStore = globalThis as unknown as {
  __pontoRateLimitStore?: Map<string, Bucket>;
};

const store: Map<string, Bucket> = (globalStore.__pontoRateLimitStore ??= new Map());

export type RateLimitResult = { ok: boolean; retryAfterSeconds: number; remaining: number };

export function rateLimit(key: string, options: { limit: number; windowMs: number }): RateLimitResult {
  const now = Date.now();
  const existing = store.get(key);

  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + options.windowMs });
    maybeCleanup(now);
    return { ok: true, retryAfterSeconds: 0, remaining: options.limit - 1 };
  }

  existing.count += 1;
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
  if (existing.count > options.limit) {
    return { ok: false, retryAfterSeconds, remaining: 0 };
  }
  return { ok: true, retryAfterSeconds: 0, remaining: options.limit - existing.count };
}

function maybeCleanup(now: number) {
  if (store.size < 5_000) return;
  for (const [key, bucket] of store) {
    if (bucket.resetAt <= now) store.delete(key);
  }
}

/** Para testes. */
export function resetRateLimitStore() {
  store.clear();
}
