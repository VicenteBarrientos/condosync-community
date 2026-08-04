import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "./prisma";

/**
 * Bóveda de cuentas en este dispositivo.
 * Guarda (cifradas) las session tokens de NextAuth de cada cuenta con la que
 * se ha iniciado sesión, para poder cambiar de cuenta sin re-autenticar.
 *
 * Cookie httpOnly cifrada con NEXTAUTH_SECRET. No es multi-dispositivo:
 * solo recuerda cuentas en este navegador.
 */

export const ACCOUNT_VAULT_COOKIE = "condosync_accounts";
/** Flag: el usuario está agregando otra cuenta (no enlazar OAuth a la sesión actual). */
export const ADDING_ACCOUNT_COOKIE = "condosync_adding_account";
/** Header que setea el middleware en callbacks OAuth / agregar cuenta. */
export const IGNORE_SESSION_HEADER = "x-condosync-ignore-session";
const MAX_ACCOUNTS = 6;
const ALGO = "aes-256-gcm";

export type VaultAccount = {
  userId: string;
  email: string;
  name: string | null;
  image: string | null;
  sessionToken: string;
  lastUsedAt: number;
};

export type AccountVault = {
  accounts: VaultAccount[];
};

function secureCookiesEnabled(): boolean {
  // Alineado con NextAuth: secure si NEXTAUTH_URL es https (prod).
  // También en NODE_ENV=production por si falta la URL en algún edge case.
  return (
    process.env.NODE_ENV === "production" ||
    (process.env.NEXTAUTH_URL ?? "").startsWith("https://")
  );
}

/** Nombre de la cookie de sesión de NextAuth v4 (database sessions). */
export function sessionCookieName(): string {
  return secureCookiesEnabled() ? "__Secure-next-auth.session-token" : "next-auth.session-token";
}

function vaultKey(): Buffer | null {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) return null;
  return createHash("sha256").update(secret).digest();
}

function seal(payload: AccountVault): string | null {
  const key = vaultKey();
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, key, iv);
  const json = JSON.stringify(payload);
  const enc = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64url");
}

function unseal(raw: string): AccountVault | null {
  const key = vaultKey();
  if (!key) return null;
  try {
    const buf = Buffer.from(raw, "base64url");
    if (buf.length < 12 + 16 + 1) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = createDecipheriv(ALGO, key, iv);
    decipher.setAuthTag(tag);
    const json = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(json) as AccountVault;
    if (!parsed || !Array.isArray(parsed.accounts)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Opciones iguales a las de NextAuth (path/sameSite/secure) para que set/delete peguen. */
function sessionCookieOpts(maxAgeSec: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: secureCookiesEnabled(),
    maxAge: maxAgeSec,
  };
}

function vaultCookieOpts(maxAgeSec: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: secureCookiesEnabled(),
    maxAge: maxAgeSec,
  };
}

export async function readAccountVault(): Promise<AccountVault> {
  const c = await cookies();
  const raw = c.get(ACCOUNT_VAULT_COOKIE)?.value;
  if (!raw) return { accounts: [] };
  return unseal(raw) ?? { accounts: [] };
}

export async function writeAccountVault(vault: AccountVault): Promise<void> {
  const sealed = seal(vault);
  if (!sealed) return;
  const c = await cookies();
  // 365 días para que coincida con la duración de las sesiones en la base de datos.
  c.set(ACCOUNT_VAULT_COOKIE, sealed, vaultCookieOpts(60 * 60 * 24 * 365));
}

export async function clearAccountVault(): Promise<void> {
  const c = await cookies();
  c.set(ACCOUNT_VAULT_COOKIE, "", { ...vaultCookieOpts(0), maxAge: 0 });
}

export async function getSessionTokenFromCookies(): Promise<string | null> {
  const c = await cookies();
  // Preferir el nombre canónico; por si quedó la variante no-secure de un entorno viejo.
  return (
    c.get(sessionCookieName())?.value ??
    c.get("__Secure-next-auth.session-token")?.value ??
    c.get("next-auth.session-token")?.value ??
    null
  );
}

export async function setSessionTokenCookie(token: string): Promise<void> {
  const c = await cookies();
  const name = sessionCookieName();
  const other =
    name === "__Secure-next-auth.session-token"
      ? "next-auth.session-token"
      : "__Secure-next-auth.session-token";

  // Borrar la variante "incorrecta" para que NextAuth no lea una cookie vieja.
  c.set(other, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: other.startsWith("__Secure-"),
    maxAge: 0,
  });

  // Alineado con la duración extendida de sesión de NextAuth (365 días).
  c.set(name, token, sessionCookieOpts(60 * 60 * 24 * 365));
}

/**
 * Limpia la cookie de sesión activa SIN borrar la fila Session en DB
 * (así la bóveda sigue pudiendo reutilizar ese token).
 */
export async function clearSessionTokenCookie(): Promise<void> {
  const c = await cookies();
  // maxAge:0 con los mismos atributos que usó NextAuth — delete() a veces no alcanza
  // si secure/path no coinciden.
  for (const name of ["next-auth.session-token", "__Secure-next-auth.session-token"] as const) {
    c.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: name.startsWith("__Secure-"),
      maxAge: 0,
    });
  }
}

/** Marca el flujo "agregar otra cuenta" (evita que NextAuth enlace OAuth a la sesión anterior). */
export async function setAddingAccountFlag(): Promise<void> {
  const c = await cookies();
  c.set(ADDING_ACCOUNT_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: secureCookiesEnabled(),
    maxAge: 60 * 15, // 15 min para completar Google
  });
}

export async function clearAddingAccountFlag(): Promise<void> {
  const c = await cookies();
  c.set(ADDING_ACCOUNT_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: secureCookiesEnabled(),
    maxAge: 0,
  });
}

export async function isAddingAccount(): Promise<boolean> {
  const c = await cookies();
  return c.get(ADDING_ACCOUNT_COOKIE)?.value === "1";
}

/**
 * Registra o actualiza la cuenta activa en la bóveda (llamar con sesión real, no demo).
 */
export async function syncActiveAccountToVault(user: {
  id: string;
  email?: string | null;
  name?: string | null;
  image?: string | null;
}): Promise<void> {
  if (!user.email) return;
  const token = await getSessionTokenFromCookies();
  if (!token) return;

  const vault = await readAccountVault();
  const now = Date.now();
  const rest = vault.accounts.filter((a) => a.userId !== user.id && a.sessionToken !== token);
  const next: VaultAccount = {
    userId: user.id,
    email: user.email,
    name: user.name ?? null,
    image: user.image ?? null,
    sessionToken: token,
    lastUsedAt: now,
  };
  // Más reciente primero; tope MAX_ACCOUNTS.
  const accounts = [next, ...rest]
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
    .slice(0, MAX_ACCOUNTS);
  await writeAccountVault({ accounts });
}

/** Quita una cuenta de la bóveda (no borra la sesión en DB). */
export async function removeAccountFromVault(userId: string): Promise<void> {
  const vault = await readAccountVault();
  await writeAccountVault({
    accounts: vault.accounts.filter((a) => a.userId !== userId),
  });
}

export type VaultAccountPublic = {
  userId: string;
  email: string;
  name: string | null;
  image: string | null;
  lastUsedAt: number;
};

/**
 * Lista cuentas de la bóveda con sesión aún válida en DB.
 * Solo lectura (no escribe cookies — seguro en Server Components).
 */
export async function listValidVaultAccounts(excludeUserId?: string | null): Promise<VaultAccountPublic[]> {
  const vault = await readAccountVault();
  if (vault.accounts.length === 0) return [];

  const tokens = vault.accounts.map((a) => a.sessionToken);
  const sessions = await prisma.session.findMany({
    where: {
      sessionToken: { in: tokens },
      expires: { gt: new Date() },
    },
    select: { sessionToken: true, userId: true },
  });
  const validTokens = new Set(sessions.map((s) => s.sessionToken));

  return vault.accounts
    .filter((a) => validTokens.has(a.sessionToken))
    .filter((a) => !excludeUserId || a.userId !== excludeUserId)
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
    .map(({ userId, email, name, image, lastUsedAt }) => ({
      userId,
      email,
      name,
      image,
      lastUsedAt,
    }));
}

/** Limpia de la bóveda las sesiones vencidas (solo desde Server Actions). */
export async function pruneExpiredVaultAccounts(): Promise<void> {
  const vault = await readAccountVault();
  if (vault.accounts.length === 0) return;
  const tokens = vault.accounts.map((a) => a.sessionToken);
  const sessions = await prisma.session.findMany({
    where: {
      sessionToken: { in: tokens },
      expires: { gt: new Date() },
    },
    select: { sessionToken: true },
  });
  const validTokens = new Set(sessions.map((s) => s.sessionToken));
  const stillValid = vault.accounts.filter((a) => validTokens.has(a.sessionToken));
  if (stillValid.length !== vault.accounts.length) {
    await writeAccountVault({ accounts: stillValid });
  }
}

export async function findVaultAccount(userId: string): Promise<VaultAccount | null> {
  const vault = await readAccountVault();
  return vault.accounts.find((a) => a.userId === userId) ?? null;
}
