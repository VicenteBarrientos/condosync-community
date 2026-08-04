import type { Metadata } from "next";
import { requireResidente } from "@/lib/residente-session";
import { getSolicitudesDeUnidad } from "@/lib/data";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NuevaSolicitudForm } from "@/components/portal/nueva-solicitud-form";
import { formatFecha } from "@/lib/utils";

export const metadata: Metadata = { title: "Mis solicitudes — CondoSync" };

function EstadoSolicitudBadge({ estado }: { estado: "ABIERTA" | "EN_PROCESO" | "RESUELTA" }) {
  if (estado === "RESUELTA") return <Badge tono="verde">Resuelta</Badge>;
  if (estado === "EN_PROCESO") return <Badge tono="azul">En proceso</Badge>;
  return <Badge tono="amarillo">Abierta</Badge>;
}

export default async function SolicitudesResidentePage() {
  const residente = await requireResidente();
  const solicitudes = await getSolicitudesDeUnidad(residente.unidad.id);

  return (
    <>
      <PageHeader
        title="Solicitudes y reclamos"
        subtitle="Reporta problemas del edificio y sigue su avance"
        backHref="/portal"
        backLabel="Mi portal"
      />

      <div className="space-y-6">
        <NuevaSolicitudForm />

        {solicitudes.length > 0 && (
          <section>
            <h2 className="mb-3 text-base font-semibold text-gray-900">Historial ({solicitudes.length})</h2>
            <div className="space-y-3">
              {solicitudes.map((s) => (
                <Card key={s.id}>
                  <CardBody className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900">{s.titulo}</p>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-gray-600">{s.detalle}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <EstadoSolicitudBadge estado={s.estado} />
                        <p className="mt-1 text-xs text-gray-400">{formatFecha(s.createdAt)}</p>
                      </div>
                    </div>
                    {s.respuesta && (
                      <div className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">
                        <span className="font-medium">Respuesta de la administración:</span>{" "}
                        <span className="whitespace-pre-wrap">{s.respuesta}</span>
                      </div>
                    )}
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
