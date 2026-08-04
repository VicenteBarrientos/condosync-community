import { timingSafeEqual } from "node:crypto";
import { limpiarColillasExpiradas } from "@/lib/colilla-gc";

export const runtime = "nodejs";

function autorizado(header: string | null, secret: string): boolean {
  if (!header?.startsWith("Bearer ")) return false;
  const recibido = Buffer.from(header.slice(7));
  const esperado = Buffer.from(secret);
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "Cron no configurado." }, { status: 503 });
  if (!autorizado(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  return Response.json(await limpiarColillasExpiradas());
}
