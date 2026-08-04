import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getEspaciosCondominio } from "@/lib/data";
import { withRetry } from "@/lib/retry";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NuevoEspacioForm } from "@/components/espacios/nuevo-espacio-form";
import { ResolverReserva } from "@/components/espacios/resolver-reserva";
import { EliminarEspacioButton } from "@/components/espacios/eliminar-espacio-button";
import { formatFechaDia } from "@/lib/utils";

export const metadata: Metadata = { title: "Espacios comunes — CondoSync" };

export default async function EspaciosAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const condominio = await withRetry(() =>
    prisma.condominio.findFirst({
      where: { id, userId: user.id },
      select: { id: true, nombre: true },
    })
  );
  if (!condominio) notFound();

  const espacios = await getEspaciosCondominio(id, user.id);
  const pendientesTotal = espacios.reduce(
    (s, e) => s + e.reservas.filter((r) => r.estado === "PENDIENTE").length,
    0
  );

  return (
    <>
      <PageHeader
        title="Espacios comunes"
        subtitle={`${condominio.nombre}${pendientesTotal > 0 ? ` · ${pendientesTotal} reserva(s) por confirmar` : ""}`}
        backHref={`/edificios/${id}`}
        backLabel={condominio.nombre}
      />

      <div className="space-y-6">
        <NuevoEspacioForm condominioId={id} />

        {espacios.map((espacio) => {
          const pendientes = espacio.reservas.filter((r) => r.estado === "PENDIENTE");
          const aprobadas = espacio.reservas.filter((r) => r.estado === "APROBADA");
          return (
            <Card key={espacio.id}>
              <CardBody>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-gray-900">{espacio.nombre}</h3>
                    {espacio.descripcion && <p className="text-xs text-gray-400">{espacio.descripcion}</p>}
                  </div>
                  <EliminarEspacioButton espacioId={espacio.id} nombre={espacio.nombre} />
                </div>

                {pendientes.length === 0 && aprobadas.length === 0 && (
                  <p className="text-sm text-gray-400">Sin reservas por ahora.</p>
                )}

                {pendientes.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-amber-600">Por confirmar</p>
                    {pendientes.map((r) => (
                      <div key={r.id} className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm text-gray-900">
                            <span className="font-semibold">{formatFechaDia(r.fecha)}</span> — Unidad {r.unidad.numero}
                            {r.unidad.residente ? ` (${r.unidad.residente.nombre})` : ""}
                          </p>
                          <Badge tono="amarillo">Pendiente</Badge>
                        </div>
                        {r.nota && <p className="mt-1 text-xs text-gray-500">{r.nota}</p>}
                        <div className="mt-2">
                          <ResolverReserva reservaId={r.id} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {aprobadas.length > 0 && (
                  <div className="mt-4 space-y-1">
                    <p className="text-xs font-medium uppercase tracking-wide text-green-600">Próximas aprobadas</p>
                    {aprobadas.map((r) => (
                      <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2">
                        <p className="text-sm text-gray-700">
                          {formatFechaDia(r.fecha)} — Unidad {r.unidad.numero}
                          {r.unidad.residente ? ` (${r.unidad.residente.nombre})` : ""}
                        </p>
                        <ResolverReserva reservaId={r.id} soloRechazo />
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          );
        })}
      </div>
    </>
  );
}
