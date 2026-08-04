import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { putPrivate } from "./blob";
import { generarColillaPdf, type ColillaArgs } from "./pdf-colilla";

const TOKEN_TTL_SEGUNDOS = 72 * 60 * 60;

export type ClaimsColilla = {
  v: 1;
  cobroId: string;
  gastoId: string;
  unidadId: string;
  condominioId: string;
  archivoId: string;
  exp: number;
};

function baseUrl(): string {
  return (process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "");
}

function secretColilla(): string {
  const secret = process.env.COLILLA_SHARE_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("Falta COLILLA_SHARE_SECRET o NEXTAUTH_SECRET.");
  return secret;
}

function signature(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function firmarTokenColilla(claims: ClaimsColilla, secret: string): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${signature(payload, secret)}`;
}

export function verificarTokenColilla(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): ClaimsColilla | null {
  const [payload, firma, extra] = token.split(".");
  if (!payload || !firma || extra) return null;
  const esperada = Buffer.from(signature(payload, secret));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;

  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<ClaimsColilla>;
    if (
      claims.v !== 1 ||
      typeof claims.cobroId !== "string" ||
      typeof claims.gastoId !== "string" ||
      typeof claims.unidadId !== "string" ||
      typeof claims.condominioId !== "string" ||
      typeof claims.archivoId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(claims.archivoId) ||
      !Number.isSafeInteger(claims.exp) ||
      (claims.exp as number) <= nowSeconds
    ) {
      return null;
    }
    return claims as ClaimsColilla;
  } catch {
    return null;
  }
}

export function pathnameColilla(claims: Pick<ClaimsColilla, "archivoId" | "exp">): string {
  return `colillas/${claims.exp}/${claims.archivoId}.pdf`;
}

/** Guarda una colilla privada y devuelve un enlace firmado de corta duración. */
export async function subirColillaPdf(
  colilla: ColillaArgs,
  scope: { cobroId: string; gastoId: string; unidadId: string; condominioId: string }
): Promise<{ url: string; bytes: Uint8Array }> {
  const bytes = await generarColillaPdf(colilla);
  const claims: ClaimsColilla = {
    v: 1,
    ...scope,
    archivoId: randomUUID(),
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SEGUNDOS,
  };
  const file = new File([bytes as unknown as BlobPart], "colilla.pdf", { type: "application/pdf" });
  await putPrivate(pathnameColilla(claims), file, {
    contentType: "application/pdf",
    allowOverwrite: false,
  });

  const token = firmarTokenColilla(claims, secretColilla());
  return { url: `${baseUrl()}/api/colillas/compartida?token=${encodeURIComponent(token)}`, bytes };
}
