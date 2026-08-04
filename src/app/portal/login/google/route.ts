import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomBytes } from "crypto";

/** Cookie de un solo uso para validar el `state` del callback (protección CSRF del flujo OAuth). */
const STATE_COOKIE = "condosync_residente_google_state";

function baseUrl(): string {
  return (process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "");
}

/** Arranca el login de residente con Google: guarda un `state` y redirige al consentimiento de Google. */
export async function GET() {
  const state = randomBytes(24).toString("hex");
  const c = await cookies();
  c.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 5 * 60,
  });

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: `${baseUrl()}/portal/login/google/callback`,
    response_type: "code",
    scope: "openid email",
    state,
    prompt: "select_account",
  });

  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}
