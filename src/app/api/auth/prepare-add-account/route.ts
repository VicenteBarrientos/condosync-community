import { NextResponse } from "next/server";
import { ADDING_ACCOUNT_COOKIE } from "@/lib/account-vault";

/**
 * Limpia la cookie de sesión de NextAuth y marca "agregar otra cuenta".
 * Set-Cookie en la respuesta HTTP real (más fiable que solo Server Actions).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const base =
    process.env.NEXTAUTH_URL?.replace(/\/$/, "") ||
    `${url.protocol}//${url.host}`;

  const res = NextResponse.redirect(`${base}/login?add=1`);
  const secure =
    process.env.NODE_ENV === "production" ||
    (process.env.NEXTAUTH_URL ?? "").startsWith("https://");

  const expired = new Date(0);

  function clearCookie(name: string, cookieSecure: boolean) {
    res.cookies.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: cookieSecure,
      maxAge: 0,
      expires: expired,
    });
  }

  // Variantes de la cookie de sesión NextAuth (secure / no-secure / chunks).
  clearCookie("next-auth.session-token", false);
  clearCookie("next-auth.session-token", true);
  clearCookie("__Secure-next-auth.session-token", true);
  for (let i = 0; i < 5; i++) {
    clearCookie(`next-auth.session-token.${i}`, false);
    clearCookie(`next-auth.session-token.${i}`, true);
    clearCookie(`__Secure-next-auth.session-token.${i}`, true);
  }

  clearCookie("condosync_demo", secure);

  res.cookies.set(ADDING_ACCOUNT_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: 60 * 30,
  });

  return res;
}
