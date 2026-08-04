import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { getGastoComunDetalle } from "@/lib/data";
import { withRetry } from "@/lib/retry";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui/page-header";
import { EditarCobroForm } from "@/components/forms/editar-cobro-form";

type Params = { id: string; gastoId: string };

export const metadata: Metadata = { title: "Editar cobro — CondoSync" };

export default async function EditarCobroPage({ params }: { params: Promise<Params> }) {
  const { id, gastoId } = await params;
  const user = await requireUser();
  const gasto = await getGastoComunDetalle(gastoId, user.id);
  if (!gasto || gasto.condominioId !== id) notFound();

  const esquemas = await withRetry(() =>
    prisma.esquemaCoeficiente.findMany({
      where: { condominioId: id },
      select: { id: true, nombre: true, esDefault: true },
      orderBy: [{ esDefault: "desc" }, { nombre: "asc" }],
    })
  );

  const hayPagos = gasto.cobros.some((c) => c.estado === "PAGADO");
  const hayMesPosterior = Boolean(
    await withRetry(() =>
      prisma.gastoComun.findFirst({
        where: {
          condominioId: id,
          OR: [{ anio: { gt: gasto.anio } }, { anio: gasto.anio, mes: { gt: gasto.mes } }],
        },
        select: { id: true },
      })
    )
  );
  const vencStr = gasto.fechaVencimiento
    ? new Date(gasto.fechaVencimiento).toISOString().slice(0, 10)
    : "";

  return (
    <>
      <PageHeader
        title={`Editar cobro — ${gasto.condominio.nombre}`}
        backHref={`/edificios/${id}?gasto=${gastoId}#gastos`}
        backLabel="Volver al cobro"
      />

      <EditarCobroForm
        gastoId={gastoId}
        unidadCount={gasto.cobros.length}
        esquemas={esquemas}
        mes={gasto.mes}
        anio={gasto.anio}
        partidasIniciales={gasto.partidas.map((p) => ({
          categoria: p.categoria,
          descripcion: p.descripcion,
          monto: p.monto,
          esquemaId: p.esquemaId,
        }))}
        fechaVencimientoInicial={vencStr}
        descripcionInicial={gasto.descripcion ?? ""}
        hayPagos={hayPagos}
        hayMesPosterior={hayMesPosterior}
      />
    </>
  );
}
