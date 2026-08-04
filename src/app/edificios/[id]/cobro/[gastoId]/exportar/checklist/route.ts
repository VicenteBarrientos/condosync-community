import { getCurrentUser } from "@/lib/session";
import { cargarColillasGastoComun, parsearOpcionesExportColilla } from "@/lib/colilla-datos";
import { respuestaPdfColilla } from "@/lib/colilla-export-response";
import { generarChecklistPdf } from "@/lib/pdf-checklist";
import { esMoroso } from "@/lib/utils";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; gastoId: string }> }
) {
  const { id, gastoId } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado.", { status: 401 });

  const url = new URL(request.url);
  const colillas = await cargarColillasGastoComun(gastoId, id, user.id, parsearOpcionesExportColilla(url.searchParams));
  if (!colillas?.length) {
    return new Response("No encontramos cobros o no tienes permiso.", { status: 404 });
  }

  const ahora = new Date();
  const bytes = await generarChecklistPdf({
    condominioNombre: colillas[0].condominio.nombre,
    mes: colillas[0].gasto.mes,
    anio: colillas[0].gasto.anio,
    filas: colillas.map((c) => ({
      numero: c.unidad.numero,
      piso: c.unidad.piso,
      residenteNombre: c.residenteNombre,
      monto: c.cobro.monto,
      estado: c.cobro.estado,
      moroso: esMoroso(c.cobro.estado, c.gasto.fechaVencimiento, ahora),
      medioEntrega: c.medioEntrega ?? "IMPRESO",
    })),
  });

  return respuestaPdfColilla(bytes, `checklist-${colillas[0].gasto.mes}-${colillas[0].gasto.anio}.pdf`);
}