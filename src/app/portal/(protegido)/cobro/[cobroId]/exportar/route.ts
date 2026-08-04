import { getResidenteActual } from "@/lib/residente-session";
import { prisma } from "@/lib/prisma";
import { exportarGastoComunExcel } from "@/lib/excel-gasto-comun";
import { nombreMes } from "@/lib/utils";

/** Descarga (solo para la propia unidad) el desglose del gasto común de un mes puntual. */
export async function GET(_request: Request, { params }: { params: Promise<{ cobroId: string }> }) {
  const { cobroId } = await params;
  const residente = await getResidenteActual();
  if (!residente) return new Response("No autorizado.", { status: 401 });

  const cobro = await prisma.cobro.findFirst({
    where: { id: cobroId, unidadId: residente.unidad.id },
    include: {
      unidad: { include: { residente: { select: { nombre: true } } } },
      gastoComun: {
        include: {
          condominio: { select: { nombre: true } },
          partidas: { select: { categoria: true, descripcion: true, monto: true }, orderBy: [{ categoria: "asc" }, { createdAt: "asc" }] },
        },
      },
    },
  });
  if (!cobro) return new Response("No encontramos ese cobro o no tienes permiso.", { status: 404 });

  const buffer = exportarGastoComunExcel({
    condominioNombre: cobro.gastoComun.condominio.nombre,
    mes: cobro.gastoComun.mes,
    anio: cobro.gastoComun.anio,
    fechaVencimiento: cobro.gastoComun.fechaVencimiento,
    partidas: cobro.gastoComun.partidas,
    cobros: [
      {
        unidad: cobro.unidad.numero,
        residente: cobro.unidad.residente?.nombre ?? "",
        montoCuota: cobro.montoCuota,
        montoFondo: cobro.montoFondo,
        saldoAnterior: cobro.saldoAnterior,
        interes: cobro.interes,
        montoMultas: cobro.montoMultas,
        monto: cobro.monto,
        estado: cobro.estado,
      },
    ],
  });

  const nombreArchivo = `gasto-comun-${nombreMes(cobro.gastoComun.mes).toLowerCase()}-${cobro.gastoComun.anio}.xlsx`;
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
    },
  });
}
