import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getCondominioDetalle } from "@/lib/data";
import { withRetry } from "@/lib/retry";
import { advertenciaSumaDefault, asegurarEsquemaDefault } from "@/lib/calculo-cobros";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { NuevoCobroForm } from "@/components/forms/nuevo-cobro-form";

export default async function NuevoCobroPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const condominio = await getCondominioDetalle(id, user.id);
  if (!condominio) notFound();

  // Edificio recién creado (sin esquema aún): crea el reparto equitativo por defecto para
  // que el formulario funcione igual que la vieja "cuota plana", sin pasos extra.
  if (condominio.unidades.length > 0) await withRetry(() => asegurarEsquemaDefault(id));

  const [esquemas, advertencia, ultimoGasto] = await Promise.all([
    withRetry(() =>
      prisma.esquemaCoeficiente.findMany({
        where: { condominioId: id },
        select: { id: true, nombre: true, esDefault: true },
        orderBy: [{ esDefault: "desc" }, { nombre: "asc" }],
      })
    ),
    withRetry(() => advertenciaSumaDefault(id)),
    withRetry(() =>
      prisma.gastoComun.findFirst({
        where: { condominioId: id },
        orderBy: [{ anio: "desc" }, { mes: "desc" }],
        select: {
          mes: true,
          anio: true,
          partidas: {
            select: { categoria: true, descripcion: true, monto: true, esquemaId: true },
            orderBy: [{ categoria: "asc" }, { createdAt: "asc" }],
          },
        },
      })
    ),
  ]);

  // Plantilla para "copiar mes anterior" + el mes siguiente como valor por defecto del form.
  const plantillaAnterior =
    ultimoGasto && ultimoGasto.partidas.length > 0
      ? { mes: ultimoGasto.mes, anio: ultimoGasto.anio, partidas: ultimoGasto.partidas }
      : null;
  const mesDefault = ultimoGasto ? (ultimoGasto.mes % 12) + 1 : undefined;
  const anioDefault = ultimoGasto ? (ultimoGasto.mes === 12 ? ultimoGasto.anio + 1 : ultimoGasto.anio) : undefined;

  return (
    <>
      <PageHeader
        title="Nuevo cobro mensual"
        subtitle={condominio.nombre}
        backHref={`/edificios/${id}`}
        backLabel={condominio.nombre}
      />

      {condominio.unidades.length === 0 ? (
        <EmptyState
          icon="🚪"
          title="Este edificio no tiene unidades"
          description="Agrega al menos una unidad antes de generar un cobro mensual."
          action={
            <Link href={`/edificios/${id}`} className={buttonVariants({ size: "sm" })}>
              Volver al edificio
            </Link>
          }
        />
      ) : (
        <>
          <NuevoCobroForm
            condominioId={id}
            unidadCount={condominio.unidades.length}
            esquemas={esquemas}
            advertencia={advertencia}
            plantillaAnterior={plantillaAnterior}
            mesDefault={mesDefault}
            anioDefault={anioDefault}
          />
          <p className="mx-auto mt-4 max-w-2xl text-center text-xs text-gray-400">
            ¿El reparto no cuadra?{" "}
            <Link href={`/edificios/${id}/coeficientes`} className="font-medium text-blue-600 hover:underline">
              Revisar coeficientes por unidad
            </Link>
          </p>
        </>
      )}
    </>
  );
}
