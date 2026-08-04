import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { withRetry } from "@/lib/retry";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { NuevaMultaForm } from "@/components/multas/nueva-multa-form";
import { AnularMultaButton } from "@/components/multas/anular-multa-button";
import { formatCLP, formatFecha } from "@/lib/utils";

export const metadata: Metadata = { title: "Multas — CondoSync" };

function EstadoMultaBadge({ estado }: { estado: "PENDIENTE" | "COBRADA" | "ANULADA" }) {
  if (estado === "COBRADA") return <Badge tono="verde">Cobrada</Badge>;
  if (estado === "ANULADA") return <Badge tono="gris">Anulada</Badge>;
  return <Badge tono="amarillo">Por cobrar</Badge>;
}

export default async function MultasPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const condominio = await withRetry(() =>
    prisma.condominio.findFirst({
      where: { id, userId: user.id },
      select: {
        id: true,
        nombre: true,
        unidades: {
          select: { id: true, numero: true, residente: { select: { nombre: true } } },
          orderBy: [{ piso: "asc" }, { numero: "asc" }],
        },
      },
    })
  );
  if (!condominio) notFound();

  const multas = await withRetry(() =>
    prisma.multa.findMany({
      where: { unidad: { condominioId: id } },
      include: {
        unidad: { select: { numero: true, residente: { select: { nombre: true } } } },
        cobro: { select: { gastoComun: { select: { mes: true, anio: true } } } },
      },
      orderBy: [{ estado: "asc" }, { createdAt: "desc" }],
    })
  );
  const pendientes = multas.filter((m) => m.estado === "PENDIENTE");

  return (
    <>
      <PageHeader
        title="Multas"
        subtitle={`${condominio.nombre}${pendientes.length > 0 ? ` · ${pendientes.length} por cobrar en el próximo mes` : ""}`}
        backHref={`/edificios/${id}`}
        backLabel={condominio.nombre}
      />

      <div className="space-y-6">
        <NuevaMultaForm
          unidades={condominio.unidades.map((u) => ({
            id: u.id,
            numero: u.numero,
            residenteNombre: u.residente?.nombre ?? null,
          }))}
        />

        {multas.length === 0 ? (
          <EmptyState
            icon="⚖️"
            title="Sin multas registradas"
            description="Cuando registres una, se cargará automáticamente en el próximo gasto común de la unidad."
          />
        ) : (
          <div className="space-y-2">
            {multas.map((m) => (
              <Card key={m.id}>
                <CardBody className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900">
                      Unidad {m.unidad.numero}
                      {m.unidad.residente && <span className="ml-2 font-normal text-gray-400">{m.unidad.residente.nombre}</span>}
                    </p>
                    <p className="mt-0.5 text-sm text-gray-600">{m.motivo}</p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      {formatFecha(m.createdAt)}
                      {m.estado === "COBRADA" && m.cobro && (
                        <> · incluida en el cobro de {m.cobro.gastoComun.mes}/{m.cobro.gastoComun.anio}</>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-gray-900">{formatCLP(m.monto)}</span>
                    <EstadoMultaBadge estado={m.estado} />
                    {m.estado === "PENDIENTE" && <AnularMultaButton multaId={m.id} />}
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
