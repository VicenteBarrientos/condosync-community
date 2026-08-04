import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { exportarUnidadesExcel } from "@/lib/excel-unidades";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado.", { status: 401 });

  const condominio = await prisma.condominio.findFirst({
    where: { id, userId: user.id },
    select: {
      nombre: true,
      unidades: {
        select: {
          numero: true,
          piso: true,
          metrosCuadrados: true,
          residente: { select: { nombre: true, email: true, telefono: true } },
        },
        orderBy: [{ piso: "asc" }, { numero: "asc" }],
      },
    },
  });
  if (!condominio) return new Response("No encontramos el edificio o no tienes permiso.", { status: 404 });

  const buffer = exportarUnidadesExcel(condominio.unidades);
  const nombreArchivo = `unidades-${condominio.nombre.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}.xlsx`;

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
    },
  });
}
