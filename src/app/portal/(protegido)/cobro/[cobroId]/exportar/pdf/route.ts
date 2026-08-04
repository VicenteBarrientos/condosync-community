import { getResidenteActual } from "@/lib/residente-session";
import { cargarColillaResidente } from "@/lib/colilla-datos";
import {
  nombreArchivoColillaIndividual,
  respuestaPdfColilla,
} from "@/lib/colilla-export-response";
import { generarColillaPdf } from "@/lib/pdf-colilla";

/** Colilla PDF del gasto común del mes (solo la unidad del residente autenticado). */
export async function GET(_request: Request, { params }: { params: Promise<{ cobroId: string }> }) {
  const { cobroId } = await params;
  const residente = await getResidenteActual();
  if (!residente) return new Response("No autorizado.", { status: 401 });

  const colilla = await cargarColillaResidente(cobroId, residente.unidad.id);
  if (!colilla) return new Response("No encontramos ese cobro o no tienes permiso.", { status: 404 });

  const bytes = await generarColillaPdf(colilla);
  return respuestaPdfColilla(
    bytes,
    nombreArchivoColillaIndividual(colilla.gasto.mes, colilla.gasto.anio, colilla.unidad.numero)
  );
}