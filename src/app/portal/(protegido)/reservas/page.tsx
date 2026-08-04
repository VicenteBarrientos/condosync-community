import type { Metadata } from "next";
import { requireResidente } from "@/lib/residente-session";
import { getEspaciosParaPortal, getReservasDeUnidad } from "@/lib/data";
import { cancelarReservaResidente } from "@/lib/actions/reservas";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { NuevaReservaForm, type EspacioOpcion } from "@/components/portal/nueva-reserva-form";
import { formatFechaDia } from "@/lib/utils";

export const metadata: Metadata = { title: "Reservas — CondoSync" };

function EstadoReservaBadge({ estado }: { estado: "PENDIENTE" | "APROBADA" | "RECHAZADA" }) {
  if (estado === "APROBADA") return <Badge tono="verde">Aprobada</Badge>;
  if (estado === "RECHAZADA") return <Badge tono="rojo">Rechazada</Badge>;
  return <Badge tono="amarillo">Pendiente</Badge>;
}

export default async function ReservasResidentePage() {
  const residente = await requireResidente();
  const [espacios, reservas] = await Promise.all([
    getEspaciosParaPortal(residente.unidad.condominio.id),
    getReservasDeUnidad(residente.unidad.id),
  ]);

  const opciones: EspacioOpcion[] = espacios.map((e) => ({
    id: e.id,
    nombre: e.nombre,
    descripcion: e.descripcion,
    fechasOcupadas: e.reservas.map((r) => r.fecha.toISOString()),
  }));

  return (
    <>
      <PageHeader
        title="Espacios comunes"
        subtitle="Reserva el quincho, la sala multiuso y más"
        backHref="/portal"
        backLabel="Mi portal"
      />

      <div className="space-y-6">
        {espacios.length === 0 ? (
          <EmptyState
            icon="🏕️"
            title="Tu edificio aún no tiene espacios reservables"
            description="Cuando tu administrador los configure, podrás reservarlos desde aquí."
          />
        ) : (
          <NuevaReservaForm espacios={opciones} />
        )}

        {reservas.length > 0 && (
          <section>
            <h2 className="mb-3 text-base font-semibold text-gray-900">Mis reservas</h2>
            <div className="space-y-2">
              {reservas.map((r) => (
                <Card key={r.id}>
                  <CardBody className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">
                        {r.espacio.nombre} — {formatFechaDia(r.fecha)}
                      </p>
                      {r.nota && <p className="text-xs text-gray-400">{r.nota}</p>}
                      {r.respuesta && (
                        <p className="mt-1 text-xs text-blue-800">Administración: {r.respuesta}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <EstadoReservaBadge estado={r.estado} />
                      {r.estado === "PENDIENTE" && (
                        <form action={cancelarReservaResidente}>
                          <input type="hidden" name="reservaId" value={r.id} />
                          <button type="submit" className="text-xs text-gray-400 transition hover:text-red-600">
                            Cancelar
                          </button>
                        </form>
                      )}
                    </div>
                  </CardBody>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
