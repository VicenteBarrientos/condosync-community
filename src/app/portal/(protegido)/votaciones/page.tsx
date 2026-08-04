import type { Metadata } from "next";
import { requireResidente } from "@/lib/residente-session";
import { prisma } from "@/lib/prisma";
import { getVotacionesParaPortal, getCoeficientesDefault } from "@/lib/data";
import { withRetry } from "@/lib/retry";
import { calcularResultados, votacionCerrada } from "@/lib/votaciones";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { VotarForm } from "@/components/portal/votar-form";
import { ResultadosVotacionView } from "@/components/votaciones/resultados-votacion";
import { formatFecha } from "@/lib/utils";

export const metadata: Metadata = { title: "Votaciones — CondoSync" };

export default async function VotacionesResidentePage() {
  const residente = await requireResidente();
  const [votaciones, coeficientes, totalUnidades] = await Promise.all([
    getVotacionesParaPortal(residente.unidad.condominio.id),
    getCoeficientesDefault(residente.unidad.condominio.id),
    withRetry(() => prisma.unidad.count({ where: { condominioId: residente.unidad.condominio.id } })),
  ]);
  const ahora = new Date();

  const abiertas = votaciones.filter((v) => !votacionCerrada(v, ahora));
  const cerradas = votaciones.filter((v) => votacionCerrada(v, ahora));

  return (
    <>
      <PageHeader
        title="Votaciones"
        subtitle="Tu voto representa a tu unidad"
        backHref="/portal"
        backLabel="Mi portal"
      />

      {votaciones.length === 0 ? (
        <EmptyState
          icon="🗳️"
          title="Sin votaciones por ahora"
          description="Cuando tu administrador abra una votación, podrás votar aquí."
        />
      ) : (
        <div className="space-y-6">
          {abiertas.map((v) => {
            const votoActual = v.votos.find((x) => x.unidadId === residente.unidad.id)?.opcionId ?? null;
            return (
              <Card key={v.id}>
                <CardBody>
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-gray-900">{v.titulo}</h3>
                      {v.descripcion && <p className="mt-0.5 whitespace-pre-wrap text-sm text-gray-500">{v.descripcion}</p>}
                      {v.fechaCierre && (
                        <p className="mt-0.5 text-xs text-gray-400">Cierra el {formatFecha(v.fechaCierre)}</p>
                      )}
                    </div>
                    <Badge tono="verde">Abierta</Badge>
                  </div>
                  <VotarForm
                    votacionId={v.id}
                    opciones={v.opciones.map((o) => ({ id: o.id, texto: o.texto }))}
                    votoActualId={votoActual}
                  />
                </CardBody>
              </Card>
            );
          })}

          {cerradas.length > 0 && (
            <section>
              <h2 className="mb-3 text-base font-semibold text-gray-900">Resultados</h2>
              <div className="space-y-4">
                {cerradas.map((v) => {
                  const votoActual = v.votos.find((x) => x.unidadId === residente.unidad.id)?.opcionId ?? null;
                  const resultados = calcularResultados({
                    opciones: v.opciones,
                    votos: v.votos,
                    totalUnidades,
                    coeficientes,
                  });
                  return (
                    <Card key={v.id}>
                      <CardBody>
                        <div className="mb-3 flex items-start justify-between gap-2">
                          <h3 className="text-base font-semibold text-gray-900">{v.titulo}</h3>
                          <Badge tono="gris">Cerrada</Badge>
                        </div>
                        <ResultadosVotacionView resultados={resultados} opcionVotadaId={votoActual} />
                      </CardBody>
                    </Card>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
