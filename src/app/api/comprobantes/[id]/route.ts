import { readStoredBlob } from "@/lib/blob";
import { prisma } from "@/lib/prisma";
import { getResidenteActual } from "@/lib/residente-session";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";

function notFound() {
  return Response.json({ error: "Archivo no encontrado." }, { status: 404 });
}

function contentDisposition(nombre: string): string {
  const ascii = nombre.replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 100) || "comprobante";
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const [admin, residente] = await Promise.all([getCurrentUser(), getResidenteActual()]);
  if (!admin && !residente) return notFound();

  const comprobante = await prisma.comprobante.findFirst({
    where: {
      id,
      OR: [
        ...(admin ? [{ partida: { gastoComun: { condominio: { userId: admin.id } } } }] : []),
        ...(residente
          ? [{ partida: { gastoComun: { condominioId: residente.unidad.condominio.id } } }]
          : []),
      ],
    },
    select: { url: true, nombreArchivo: true },
  });
  if (!comprobante) return notFound();

  const stored = await readStoredBlob(comprobante.url).catch(() => null);
  if (!stored) return notFound();

  return new Response(stored.stream, {
    headers: {
      "Content-Type": stored.contentType,
      "Content-Disposition": contentDisposition(comprobante.nombreArchivo),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
