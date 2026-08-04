import { NextResponse } from "next/server";

/**
 * Página intermedia del magic link: NO consume el token con este GET. Muchos proveedores
 * de correo (Gmail, Outlook Safe Links) pre-visitan los links de los emails por seguridad
 * antes de que la persona haga clic — si este GET gastara el token de un solo uso, ese
 * escaneo automático lo dejaría "vencido" antes de que el residente llegue a usarlo.
 * En su lugar, redirige por JS a /portal/verificar/confirmar (ahí sí se consume), con un
 * link de respaldo por si el cliente de correo no ejecuta JS.
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token) {
    return NextResponse.redirect(new URL("/portal/login?error=falta_token", request.url));
  }

  const confirmarUrl = `/portal/verificar/confirmar?token=${encodeURIComponent(token)}`;
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Entrando al portal - CondoSync</title>
<meta http-equiv="refresh" content="0;url=${confirmarUrl}">
<script>location.replace(${JSON.stringify(confirmarUrl)});</script>
</head><body style="margin:0;font-family:Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;background-color:#fff;background-image:radial-gradient(ellipse at top,rgba(37,99,235,.14),transparent 60%),linear-gradient(to right,rgba(37,99,235,.06) 1px,transparent 1px),linear-gradient(to bottom,rgba(37,99,235,.06) 1px,transparent 1px);background-size:auto,48px 48px,48px 48px;color:#111827;">
<main style="width:min(320px,calc(100% - 32px));box-sizing:border-box;border:1px solid #e5e7eb;border-radius:16px;background:#fff;padding:32px;text-align:center;box-shadow:0 1px 2px rgba(0,0,0,.04),0 8px 24px -12px rgba(0,0,0,.12);">
<img src="/logo.svg" alt="" width="48" height="48"><h1 style="margin:12px 0 0;font-size:20px;">Entrando al portal</h1>
<p style="margin:8px 0 0;color:#6b7280;font-size:14px;">Estamos verificando tu acceso...</p>
<noscript><a href="${confirmarUrl}" style="display:inline-block;margin-top:20px;border-radius:8px;background:#2563eb;padding:11px 18px;color:#fff;font-size:14px;font-weight:600;text-decoration:none;">Entrar al portal</a></noscript>
</main>
</body></html>`;

  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
