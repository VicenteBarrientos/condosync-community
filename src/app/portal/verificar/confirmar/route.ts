import { NextResponse } from "next/server";
import { canjearTokenAcceso } from "@/lib/residente-session";

/** Canjea el magic link (?token=...) por una sesión de residente y redirige al portal. */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token) {
    return NextResponse.redirect(new URL("/portal/login?error=falta_token", request.url));
  }

  const residenteId = await canjearTokenAcceso(token);
  if (!residenteId) {
    return NextResponse.redirect(new URL("/portal/login?error=token_invalido", request.url));
  }

  return NextResponse.redirect(new URL("/portal", request.url));
}
