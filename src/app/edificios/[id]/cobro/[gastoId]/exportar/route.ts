import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { exportarGastoComunExcel } from "@/lib/excel-gasto-comun";
import { nombreMes } from "@/lib/utils";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; gastoId: string }> }) {
  const { id, gastoId } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado.", { status: 401 });

  const gasto = await prisma.gastoComun.findFirst({
    where: { id: gastoId, condominioId: id, condominio: { userId: user.id } },
    include: {
      condominio: { select: { nombre: true } },
      partidas: { select: { categoria: true, descripcion: true, monto: true }, orderBy: [{ categoria: "asc" }, { createdAt: "asc" }] },
      cobros: {
        include: { unidad: { include: { residente: { select: { nombre: true } } } } },
        orderBy: [{ unidad: { piso: "asc" } }, { unidad: { numero: "asc" } }],
      },
    },
  });
  if (!gasto) return new Response("No encontramos el gasto común o no tienes permiso.", { status: 404 });

  const buffer = exportarGastoComunExcel({
    condominioNombre: gasto.condominio.nombre,
    mes: gasto.mes,
    anio: gasto.anio,
    fechaVencimiento: gasto.fechaVencimiento,
    partidas: gasto.partidas,
    cobros: gasto.cobros.map((c) => ({
      unidad: c.unidad.numero,
      residente: c.unidad.residente?.nombre ?? "",
      montoCuota: c.montoCuota,
      montoFondo: c.montoFondo,
      saldoAnterior: c.saldoAnterior,
      interes: c.interes,
      montoMultas: c.montoMultas,
      monto: c.monto,
      estado: c.estado,
    })),
  });

  const nombreArchivo = `gasto-comun-${nombreMes(gasto.mes).toLowerCase()}-${gasto.anio}.xlsx`;
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
    },
  });
}
