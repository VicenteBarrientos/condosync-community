/**
 * Reintentos cortos para fallos transitorios (Neon cold start, red, timeouts).
 * Evita el flash de error.tsx en el primer request tras login o idle.
 */

const TRANSIENT_HINTS = [
  "timeout",
  "timed out",
  "econnreset",
  "econnrefused",
  "enotfound",
  "fetch failed",
  "network",
  "connection",
  "closed",
  "too many connections",
  "server has closed",
  "socket",
  "503",
  "502",
  "504",
  "cloudflare",
  "neon",
];

export function isTransientError(error: unknown): boolean {
  if (!error) return false;
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return TRANSIENT_HINTS.some((h) => msg.includes(h));
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: { attempts?: number; baseDelayMs?: number; onlyTransient?: boolean } = {}
): Promise<T> {
  const attempts = options.attempts ?? 5;
  const baseDelayMs = options.baseDelayMs ?? 200;
  const onlyTransient = options.onlyTransient ?? true;

  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (error) {
      last = error;
      const shouldRetry = i < attempts - 1 && (!onlyTransient || isTransientError(error));
      if (!shouldRetry) throw error;
      const delay = baseDelayMs * Math.pow(2, i);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw last;
}
