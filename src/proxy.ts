import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Multi-cuenta / OAuth:
 * NextAuth lee la sesión existente en el callback de Google. Al agregar otra
 * cuenta se oculta esa cookie para evitar asociar el proveedor al usuario previo.
 *
 * Constantes duplicadas a propósito: Proxy no debe importar account-vault.
 */
const IGNORE_SESSION_HEADER = "x-condosync-ignore-session";
const ADDING_ACCOUNT_COOKIE = "condosync_adding_account";

function isSessionCookieName(name: string): boolean {
  if (name === "next-auth.session-token" || name === "__Secure-next-auth.session-token") {
    return true;
  }
  return name.startsWith("next-auth.session-token.") || name.startsWith("__Secure-next-auth.session-token.");
}

function stripSessionCookies(cookieHeader: string): string {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .filter((part) => {
      const name = part.split("=")[0]?.trim() ?? "";
      return !isSessionCookieName(name);
    })
    .join("; ");
}

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (!path.startsWith("/api/auth")) return NextResponse.next();

  const isOAuthCallback = path.startsWith("/api/auth/callback");
  const isAdding = request.cookies.get(ADDING_ACCOUNT_COOKIE)?.value === "1";
  if (!isOAuthCallback && !isAdding) return NextResponse.next();

  const headers = new Headers(request.headers);
  headers.set(IGNORE_SESSION_HEADER, "1");

  const raw = request.headers.get("cookie") ?? "";
  if (raw) {
    const kept = stripSessionCookies(raw);
    if (kept) headers.set("cookie", kept);
    else headers.delete("cookie");
  }

  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/api/auth/:path*"],
};
