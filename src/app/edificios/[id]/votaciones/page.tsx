import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getVotacionesCondominio, getCoeficientesDefault } from "@/lib/data";
import { withRetry } from "@/lib/retry";
import { calcularResultados, votacionCerrada } from "@/lib/votaciones";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { NuevaVotacionForm } from "@/components/votaciones/nueva-votacion-form";
import { ResultadosVotacionView } from "@/components/votaciones/resultados-votacion";
import { CerrarVotacionButton, EliminarVotacionButton } from "@/components/votaciones/acciones-votacion";
import { formatFecha } from "@/lib/utils";

export const metadata: Metadata = { title: "Votaciones — CondoSync" };

export default async function VotacionesAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const condominio = await withRetry(() =>
    prisma.condominio.findFirst({
      where: { id, userId: user.id },
      select: { id: true, nombre: true, _count: { select: { unidades: true } } },
    })
  );
  if (!condominio) notFound();

  const [votaciones, coeficientes] = await Promise.all([
    getVotacionesCondominio(id, user.id),
    getCoeficientesDefault(id),
  ]);
  const ahora = new Date();

  return (
    <>
      <PageHeader
        title="Votaciones"
        subtitle={condominio.nombre}
        backHref={`/edificios/${id}`}
        backLabel={condominio.nombre}
      />

      <div className="space-y-6">
        <NuevaVotacionForm condominioId={id} />

        {votaciones.length === 0 ? (
          <EmptyState
            icon="🗳️"
            title="Sin votaciones todavía"
            description="Crea una y los residentes podrán votar desde su portal."
          />
        ) : (
          votaciones.map((v) => {
            const cerrada = votacionCerrada(v, ahora);
            const resultados = calcularResultados({
              opciones: v.opciones,
              votos: v.votos,
              totalUnidades: condominio._count.unidades,
              coeficientes,
            });
            return (
              <Card key={v.id}>
                <CardBody>
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-gray-900">{v.titulo}</h3>
                      {v.descripcion && <p className="mt-0.5 whitespace-pre-wrap text-sm text-gray-500">{v.descripcion}</p>}
                      <p className="mt-0.5 text-xs text-gray-400">
                        Creada el {formatFecha(v.createdAt)}
                        {v.fechaCierre && ` · cierra el ${formatFecha(v.fechaCierre)}`}
                      </p>
                    </div>
                    {cerrada ? <Badge tono="gris">Cerrada</Badge> : <Badge tono="verde">Abierta</Badge>}
                  </div>

                  <ResultadosVotacionView resultados={resultados} />

                  <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
                    {!cerrada ? <CerrarVotacionButton votacionId={v.id} /> : <span />}
                    <EliminarVotacionButton votacionId={v.id} />
                  </div>
                </CardBody>
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}
