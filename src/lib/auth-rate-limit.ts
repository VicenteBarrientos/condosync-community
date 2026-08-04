import { createHmac } from "node:crypto";
import { prisma } from "./prisma";

type Limite = { namespace: string; value: string; max: number; windowMs: number };
type FlujoPortal = "password" | "codigo";

function secret(): string {
  const value = process.env.AUTH_RATE_LIMIT_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim();
  if (!value) throw new Error("Falta AUTH_RATE_LIMIT_SECRET o NEXTAUTH_SECRET.");
  return value;
}

function key(limite: Limite): string {
  return createHmac("sha256", secret())
    .update(`${limite.namespace}:${limite.value.trim().toLowerCase()}`)
    .digest("hex");
}

async function consumir(limite: Limite, now: Date): Promise<boolean> {
  const windowStart = new Date(now.getTime() - limite.windowMs);
  const expiresAt = new Date(now.getTime() + limite.windowMs * 2);
  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "AuthRateLimit" ("key", "windowStart", "count", "expiresAt")
    VALUES (${key(limite)}, ${now}, 1, ${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "AuthRateLimit"."windowStart" <= ${windowStart} THEN 1
        ELSE "AuthRateLimit"."count" + 1
      END,
      "windowStart" = CASE
        WHEN "AuthRateLimit"."windowStart" <= ${windowStart} THEN ${now}
        ELSE "AuthRateLimit"."windowStart"
      END,
      "expiresAt" = ${expiresAt}
    RETURNING "count"
  `;
  return (rows[0]?.count ?? limite.max + 1) <= limite.max;
}

function confiarEnHeadersProxy(): boolean {
  return process.env.VERCEL === "1" || process.env.AUTH_TRUST_PROXY_HEADERS === "true";
}

/**
 * Lee la IP solo cuando la plataforma o el operador garantizan que el proxy sobrescribe
 * la cabecera elegida. En despliegues directos se omite el bucket por IP para evitar que
 * un cliente falsifique X-Forwarded-For o que todos compartan un bucket "desconocido".
 */
export function ipDesdeHeaders(headers: Headers, trustProxy = confiarEnHeadersProxy()): string | null {
  if (!trustProxy) return null;
  const configuredHeader = (process.env.AUTH_CLIENT_IP_HEADER ?? "x-forwarded-for").trim().toLowerCase();
  const headerName = /^[a-z0-9-]+$/.test(configuredHeader) ? configuredHeader : "x-forwarded-for";
  return headers.get(headerName)?.split(",")[0]?.trim() || null;
}

async function consumirTodos(limites: Limite[], now: Date): Promise<boolean> {
  let permitido = true;
  for (const limite of limites) {
    const actualOk = await consumir(limite, now);
    if (!actualOk) permitido = false;
  }
  await prisma.authRateLimit.deleteMany({ where: { expiresAt: { lt: now } } }).catch(() => undefined);
  return permitido;
}

/** Límite persistente por destinatario y, cuando es confiable, por IP. */
export async function permitirEnvioMagicLink(
  email: string,
  ip: string | null,
  now = new Date()
): Promise<boolean> {
  const limites: Limite[] = [
    { namespace: "magic-email", value: email, max: 3, windowMs: 15 * 60_000 },
  ];
  if (ip) limites.push({ namespace: "magic-ip", value: ip, max: 10, windowMs: 10 * 60_000 });
  return consumirTodos(limites, now);
}

/** Protege el login por contraseña y el canje de códigos contra fuerza bruta distribuida. */
export async function permitirIntentoPortal(
  flujo: FlujoPortal,
  email: string,
  ip: string | null,
  now = new Date()
): Promise<boolean> {
  const limites: Limite[] = [
    { namespace: `portal-${flujo}-email`, value: email, max: 8, windowMs: 15 * 60_000 },
  ];
  if (ip) {
    limites.push({ namespace: `portal-${flujo}-ip`, value: ip, max: 30, windowMs: 15 * 60_000 });
  }
  return consumirTodos(limites, now);
}
