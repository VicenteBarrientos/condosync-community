"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  clearAccountVault,
  clearAddingAccountFlag,
  clearSessionTokenCookie,
  findVaultAccount,
  getSessionTokenFromCookies,
  listValidVaultAccounts,
  pruneExpiredVaultAccounts,
  readAccountVault,
  removeAccountFromVault,
  setAddingAccountFlag,
  setSessionTokenCookie,
  syncActiveAccountToVault,
  writeAccountVault,
} from "@/lib/account-vault";
import { DEMO_COOKIE } from "@/lib/demo";
import { getCurrentUser } from "@/lib/session";
import { withRetry } from "@/lib/retry";

/** Guarda la sesión actual en la bóveda del dispositivo (llamar al montar el dashboard). */
export async function sincronizarCuentaActiva(): Promise<void> {
  // Primero quitar el flag: si queda activo, /api/auth/session ignora la cookie nueva.
  await clearAddingAccountFlag();

  const user = await getCurrentUser();
  if (!user || user.esDemo) return;
  await syncActiveAccountToVault(user);
  await pruneExpiredVaultAccounts();
}

/**
 * Cambia a otra cuenta ya recordada en este dispositivo (sesión aún válida).
 * No hace redirect: el cliente debe navegar con hard reload para no reusar cache RSC.
 */
export async function cambiarCuenta(
  userId: string
): Promise<{ error?: string; ok?: true }> {
  if (!userId) return { error: "Cuenta no válida." };

  const account = await findVaultAccount(userId);
  if (!account) return { error: "Esa cuenta no está guardada en este dispositivo." };

  const session = await withRetry(() =>
    prisma.session.findUnique({
      where: { sessionToken: account.sessionToken },
      select: { expires: true, userId: true },
    })
  );
  if (!session || session.expires <= new Date() || session.userId !== userId) {
    await removeAccountFromVault(userId);
    return {
      error: "La sesión de esa cuenta expiró. Inicia sesión de nuevo con su correo.",
    };
  }

  // Salir de demo si aplica.
  const c = await cookies();
  c.delete(DEMO_COOKIE);
  await clearAddingAccountFlag();

  await setSessionTokenCookie(account.sessionToken);

  // Actualiza lastUsedAt
  const vault = await readAccountVault();
  await writeAccountVault({
    accounts: vault.accounts.map((a) =>
      a.userId === userId ? { ...a, lastUsedAt: Date.now() } : a
    ),
  });

  return { ok: true };
}

/**
 * Prepara el login de una cuenta adicional: deja la sesión actual en la bóveda.
 * La limpieza de cookie + flag se hace en GET /api/auth/prepare-add-account
 * (Set-Cookie confiable en la respuesta HTTP; evita loop OAuthAccountNotLinked).
 * NO borra la Session en DB — la bóveda reutiliza ese token.
 */
export async function agregarOtraCuenta(): Promise<void> {
  const user = await getCurrentUser();
  if (user && !user.esDemo) {
    await syncActiveAccountToVault(user);
  }
  const c = await cookies();
  c.delete(DEMO_COOKIE);
  // Best-effort local; el route handler vuelve a limpiar con headers propios.
  await setAddingAccountFlag();
  await clearSessionTokenCookie();
  redirect("/api/auth/prepare-add-account");
}

/**
 * Cierra solo la cuenta actual. Si hay otra recordada con sesión válida, entra a ella.
 * Si no, va al login (las demás de la bóveda siguen disponibles ahí).
 */
export async function cerrarSesionActual(): Promise<void> {
  const user = await getCurrentUser();
  const c = await cookies();

  if (user?.esDemo) {
    c.delete(DEMO_COOKIE);
    redirect("/login");
  }

  if (user && !user.esDemo) {
    const account = await findVaultAccount(user.id);
    if (account) {
      // Invalida la sesión de NextAuth en DB.
      await prisma.session.deleteMany({ where: { sessionToken: account.sessionToken } });
      await removeAccountFromVault(user.id);
    } else {
      // Sin entrada en bóveda: borra la sesión activa de la cookie.
      const token = await getSessionTokenFromCookies();
      if (token) {
        await prisma.session.deleteMany({ where: { sessionToken: token } });
      }
    }
  }

  c.delete(DEMO_COOKIE);
  await clearSessionTokenCookie();
  await clearAddingAccountFlag();

  const others = await listValidVaultAccounts(user?.id);
  if (others[0]) {
    const res = await cambiarCuenta(others[0].userId);
    if (res.ok) redirect("/edificios");
  }

  redirect("/login");
}

/** Cierra todas las cuentas de este dispositivo e invalida sus sesiones. */
export async function cerrarTodasLasCuentas(): Promise<void> {
  const vault = await readAccountVault();
  const tokens = vault.accounts.map((a) => a.sessionToken);
  if (tokens.length > 0) {
    await prisma.session.deleteMany({ where: { sessionToken: { in: tokens } } });
  }
  // También la cookie activa por si no estaba en la bóveda.
  const active = await getSessionTokenFromCookies();
  if (active && !tokens.includes(active)) {
    await prisma.session.deleteMany({ where: { sessionToken: active } });
  }

  const c = await cookies();
  c.delete(DEMO_COOKIE);
  await clearSessionTokenCookie();
  await clearAccountVault();
  await clearAddingAccountFlag();
  redirect("/login");
}

/** Quita una cuenta de la lista sin invalidar la activa (solo olvida en este dispositivo). */
export async function olvidarCuenta(userId: string): Promise<void> {
  const user = await getCurrentUser();
  if (user?.id === userId) {
    // Olvidar la activa = cerrar sesión actual.
    await cerrarSesionActual();
    return;
  }
  const account = await findVaultAccount(userId);
  if (account) {
    await prisma.session.deleteMany({ where: { sessionToken: account.sessionToken } });
    await removeAccountFromVault(userId);
  }
}
