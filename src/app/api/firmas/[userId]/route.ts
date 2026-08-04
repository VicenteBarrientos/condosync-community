import { readStoredBlob } from "@/lib/blob";
import { prisma } from "@/lib/prisma";
import { getResidenteActual } from "@/lib/residente-session";
import { getCurrentUser } from "@/lib/session";
import { detectarTipoArchivo } from "@/lib/archivo-magic";

export const runtime = "nodejs";

function notFound() {
  return Response.json({ error: "Imagen no encontrada." }, { status: 404 });
}

export async function GET(_request: Request, context: { params: Promise<{ userId: string }> }) {
  const { userId } = await context.params;
  const [admin, residente] = await Promise.all([getCurrentUser(), getResidenteActual()]);

  const autorizadoComoAdmin = admin?.id === userId;
  const autorizadoComoResidente = residente
    ? await prisma.condominio.findFirst({
        where: { id: residente.unidad.condominio.id, userId },
        select: { id: true },
      })
    : null;
  if (!autorizadoComoAdmin && !autorizadoComoResidente) return notFound();

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { firmaUrl: true } });
  if (!user?.firmaUrl) return notFound();
  const stored = await readStoredBlob(user.firmaUrl).catch(() => null);
  if (!stored) return notFound();
  const bytes = new Uint8Array(await new Response(stored.stream).arrayBuffer());
  const tipo = detectarTipoArchivo(bytes);
  if (!tipo || !["image/png", "image/jpeg", "image/webp"].includes(tipo.mime)) return notFound();

  return new Response(bytes, {
    headers: {
      "Content-Type": tipo.mime,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
