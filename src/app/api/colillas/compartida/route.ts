import { readPrivatePathname } from "@/lib/blob";
import { pathnameColilla, verificarTokenColilla } from "@/lib/colilla-storage";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function notFound() {
  return Response.json({ error: "Documento no disponible." }, { status: 404 });
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  const secret = process.env.COLILLA_SHARE_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!token || !secret) return notFound();

  const claims = verificarTokenColilla(token, secret);
  if (!claims) return notFound();

  const cobro = await prisma.cobro.findFirst({
    where: {
      id: claims.cobroId,
      unidadId: claims.unidadId,
      gastoComun: { id: claims.gastoId, condominioId: claims.condominioId },
    },
    select: { id: true },
  });
  if (!cobro) return notFound();

  const stored = await readPrivatePathname(pathnameColilla(claims)).catch(() => null);
  if (!stored || stored.contentType !== "application/pdf") return notFound();
  return new Response(stored.stream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=colilla.pdf",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
