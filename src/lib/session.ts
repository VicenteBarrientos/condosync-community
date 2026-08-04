import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authOptions } from "./auth";
import { getDemoUserId, DEMO_EMAIL, DEMO_NOMBRE, DEMO_COOKIE } from "./demo";
import { withRetry, isTransientError } from "./retry";

export type AppUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  esDemo: boolean;
};

function isDynamicServerUsage(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const digest = "digest" in error ? String((error as { digest?: string }).digest ?? "") : "";
  const message = error instanceof Error ? error.message : String(error);
  return digest.includes("DYNAMIC") || message.includes("Dynamic server usage");
}

/** Usuario actual: primero el modo demo (cookie), si no, la sesión real de NextAuth. */
export async function getCurrentUser(): Promise<AppUser | null> {
  try {
    const c = await cookies();

    if (c.get(DEMO_COOKIE)?.value === "1") {
      const id = await withRetry(() => getDemoUserId(), {
        attempts: 3,
        baseDelayMs: 150,
        onlyTransient: true,
      });
      if (id) return { id, name: DEMO_NOMBRE, email: DEMO_EMAIL, esDemo: true };
    }

    const session = await withRetry(() => getServerSession(authOptions), {
      attempts: 3,
      baseDelayMs: 150,
      onlyTransient: true,
    });
    if (session?.user?.id) {
      return { ...session.user, esDemo: false };
    }

    return null;
  } catch (error) {
    // Durante el build, cookies() marca la ruta como dinámica — no es un fallo real.
    if (isDynamicServerUsage(error)) {
      return null;
    }
    console.warn("No se pudo resolver la sesion actual.", error);
    // Si es un error transitorio (ej. Neon cold start), lo lanzamos para que la página
    // reintente en vez de redirigir erróneamente al login.
    if (isTransientError(error)) {
      throw error;
    }
    return null;
  }
}

/** Compat: devuelve { user } o null (para generateMetadata y páginas que leen session.user.id). */
export async function getSession() {
  const user = await getCurrentUser();
  return user ? { user } : null;
}

/** Exige un usuario (real o demo). Si no hay, redirige a /login. */
export async function requireUser(): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
