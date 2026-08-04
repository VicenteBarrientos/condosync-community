import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getSolicitudesCondominio } from "@/lib/data";
import { withRetry } from "@/lib/retry";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { GestionarSolicitud } from "@/components/solicitudes/gestionar-solicitud";
import { formatFecha } from "@/lib/utils";

export const metadata: Metadata = { title: "Solicitudes — CondoSync" };

function EstadoBadge({ estado }: { estado: "ABIERTA" | "EN_PROCESO" | "RESUELTA" }) {
  if (estado === "RESUELTA") return <Badge tono="verde">Resuelta</Badge>;
  if (estado === "EN_PROCESO") return <Badge tono="azul">En proceso</Badge>;
  return <Badge tono="amarillo">Abierta</Badge>;
}

export default async function SolicitudesAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const condominio = await withRetry(() =>
    prisma.condominio.findFirst({
      where: { id, userId: user.id },
      select: { id: true, nombre: true },
    })
  );
  if (!condominio) notFound();

  const solicitudes = await getSolicitudesCondominio(id, user.id);
  const abiertas = solicitudes.filter((s) => s.estado !== "RESUELTA").length;

  return (
    <>
      <PageHeader
        title="Solicitudes de residentes"
        subtitle={`${condominio.nombre}${abiertas > 0 ? ` · ${abiertas} por resolver` : ""}`}
        backHref={`/edificios/${id}`}
        backLabel={condominio.nombre}
      />

      {solicitudes.length === 0 ? (
        <EmptyState
          icon="🛠️"
          title="Sin solicitudes"
          description="Cuando un residente reporte un problema desde su portal, aparecerá aquí."
        />
      ) : (
        <div className="space-y-3">
          {solicitudes.map((s) => (
            <Card key={s.id}>
              <CardBody className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900">{s.titulo}</p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      Unidad {s.unidad.numero}
                      {s.unidad.residente ? ` · ${s.unidad.residente.nombre}` : ""} · {formatFecha(s.createdAt)}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">{s.detalle}</p>
                  </div>
                  <div className="shrink-0">
                    <EstadoBadge estado={s.estado} />
                  </div>
                </div>
                {s.respuesta && (
                  <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">
                    <span className="font-medium">Tu respuesta:</span> {s.respuesta}
                  </p>
                )}
                <div className="mt-3 border-t border-gray-100 pt-2">
                  <GestionarSolicitud solicitudId={s.id} estadoActual={s.estado} respuestaActual={s.respuesta} />
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
