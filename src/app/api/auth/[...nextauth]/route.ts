import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";
import { ipDesdeHeaders, permitirEnvioMagicLink } from "@/lib/auth-rate-limit";

/**
 * La limpieza de sesión al "agregar otra cuenta" se hace en el proxy de Next.js
 * (src/proxy.ts): NextAuth App Router lee cookies vía next/headers,
 * no del Request, así que filtrar aquí no alcanza.
 */
const handler = NextAuth(authOptions);

export { handler as GET };

export async function POST(request: Request, context: unknown) {
  const pathname = new URL(request.url).pathname;
  if (pathname.endsWith("/signin/email")) {
    const formData = await request.clone().formData().catch(() => null);
    const email = String(formData?.get("email") ?? "").trim().toLowerCase();
    if (email) {
      const permitido = await permitirEnvioMagicLink(email, ipDesdeHeaders(request.headers)).catch(() => false);
      if (!permitido) {
        return Response.json({ error: "Demasiados intentos. Espera unos minutos." }, { status: 429 });
      }
    }
  }
  return handler(request, context as never);
}
