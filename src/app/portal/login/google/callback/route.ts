import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { crearSesionResidente } from "@/lib/residente-session";

const STATE_COOKIE = "condosync_residente_google_state";

function baseUrl(): string {
  return (process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "");
}

function redirectError(request: Request, error: string): NextResponse {
  return NextResponse.redirect(new URL(`/portal/login?error=${error}`, request.url));
}

/**
 * Callback de Google para el portal de residentes: intercambia el `code` por el email
 * verificado de Google y, si coincide con un `Residente` ya cargado por el administrador,
 * abre sesión — sin depender de que llegue un correo.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const c = await cookies();
  const stateEsperado = c.get(STATE_COOKIE)?.value;
  c.delete(STATE_COOKIE);

  if (oauthError || !code || !state || !stateEsperado || state !== stateEsperado) {
    return redirectError(request, "google_error");
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: `${baseUrl()}/portal/login/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) return redirectError(request, "google_error");

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) return redirectError(request, "google_error");

  const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userRes.ok) return redirectError(request, "google_error");

  const userInfo = (await userRes.json()) as { email?: string; email_verified?: boolean };
  if (!userInfo.email || !userInfo.email_verified) return redirectError(request, "google_error");

  const residente = await prisma.residente.findFirst({
    where: { email: { equals: userInfo.email, mode: "insensitive" } },
    select: { id: true },
  });
  if (!residente) return redirectError(request, "google_no_registrado");

  await prisma.residente.update({ where: { id: residente.id }, data: { emailVerificadoEn: new Date() } });
  await crearSesionResidente(residente.id);

  return NextResponse.redirect(new URL("/portal", request.url));
}
