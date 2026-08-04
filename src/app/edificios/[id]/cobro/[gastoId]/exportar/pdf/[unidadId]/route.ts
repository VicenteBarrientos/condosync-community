import { getCurrentUser } from "@/lib/session";
import { cargarColillasGastoComun } from "@/lib/colilla-datos";
import {
  nombreArchivoColillaIndividual,
  respuestaPdfColilla,
} from "@/lib/colilla-export-response";
import { generarColillaPdf } from "@/lib/pdf-colilla";

/** Colilla PDF de una unidad dentro de un gasto común (admin). */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; gastoId: string; unidadId: string }> }
) {
  const { id, gastoId, unidadId } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado.", { status: 401 });

  const colillas = await cargarColillasGastoComun(gastoId, id, user.id, {
    unidadId,
  });
  if (!colillas?.length) {
    return new Response("No encontramos el cobro o no tienes permiso.", { status: 404 });
  }

  const colilla = colillas[0];
  const bytes = await generarColillaPdf(colilla);
  return respuestaPdfColilla(
    bytes,
    nombreArchivoColillaIndividual(colilla.gasto.mes, colilla.gasto.anio, colilla.unidad.numero)
  );
}
