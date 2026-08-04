import { getCurrentUser } from "@/lib/session";
import { cargarColillasGastoComun, parsearOpcionesExportColilla } from "@/lib/colilla-datos";
import {
  nombreArchivoLibroColillas,
  respuestaPdfColilla,
} from "@/lib/colilla-export-response";
import { generarLibroColillasPdf } from "@/lib/pdf-colilla";

/** Libro PDF con todas las colillas del gasto (1 por página, orden piso/número). */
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
    return new Response("No encontramos el gasto común o no tienes permiso.", { status: 404 });
  }

  const bytes = await generarLibroColillasPdf(colillas);
  const { mes, anio } = colillas[0].gasto;
  return respuestaPdfColilla(bytes, nombreArchivoLibroColillas(mes, anio));
}