import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser, getSession } from "@/lib/session";
import {
  getCondominioDetalle,
  getCondominiosDeUsuario,
  getGastoComunDetalle,
} from "@/lib/data";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { TablaMaestraUnidades } from "@/components/unidades/tabla-maestra-unidades";
import { MenuEdificio } from "@/components/edificios/menu-edificio";
import { SelectorEdificio } from "@/components/edificios/selector-edificio";
import { ImportarConIA } from "@/components/ia-import/importar-con-ia";
import { HistorialImportaciones } from "@/components/ia-import/historial-importaciones";
import { GastoComunPanel } from "@/components/cobros/gasto-comun-panel";
import { iaImportConfigurada } from "@/lib/ia-import";
import { emailConfigurado } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { deudaVigente, esMoroso, nombreMes } from "@/lib/utils";
import { withRetry } from "@/lib/retry";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const session = await getSession();
  if (!session?.user?.id) return { title: "CondoSync" };
  const c = await getCondominioDetalle(id, session.user.id);
  return { title: c ? `${c.nombre} — CondoSync` : "CondoSync" };
}

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ gasto?: string }>;
};

/**
 * Ficha unificada del edificio: dashboard interactivo + panel operativo del
 * gasto común (selector de período) + unidades.
 */
export default async function EdificioPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { gasto: gastoQuery } = await searchParams;
  const user = await requireUser();

  const [condominio, edificiosUsuario] = await withRetry(
    () =>
      Promise.all([
        getCondominioDetalle(id, user.id),
        getCondominiosDeUsuario(user.id),
      ]),
    { onlyTransient: true }
  );

  if (!condominio) notFound();

  const unidades = condominio.unidades.map((u) => ({
    id: u.id,
    numero: u.numero,
    piso: u.piso,
    metrosCuadrados: u.metrosCuadrados,
    residente: u.residente
      ? {
          nombre: u.residente.nombre,
          email: u.residente.email,
          telefono: u.residente.telefono,
          medioEntrega: u.residente.medioEntrega,
        }
      : null,
  }));

  const gastosResumen = condominio.gastosCom.map((g) => {
    const recaudado = g.cobros.filter((c) => c.estado === "PAGADO").reduce((s, c) => s + c.monto, 0);
    const pendiente = g.cobros.filter((c) => c.estado === "PENDIENTE").reduce((s, c) => s + c.monto, 0);
    return { id: g.id, mes: g.mes, anio: g.anio, recaudado, pendiente };
  });

  const ultimoGasto = condominio.gastosCom[0] ?? null;
  const ahora = new Date();
  const filasMaestras = unidades.map((unidad) => {
    const cobros = condominio.gastosCom.flatMap((gasto) =>
      gasto.cobros
        .filter((cobro) => cobro.unidadId === unidad.id)
        .map((cobro) => ({
          monto: cobro.monto,
          estado: cobro.estado,
          gastoComun: { mes: gasto.mes, anio: gasto.anio },
        }))
    );
    const ultimoCobro = ultimoGasto?.cobros.find((cobro) => cobro.unidadId === unidad.id) ?? null;
    return {
      ...unidad,
      deudaTotal: deudaVigente(cobros),
      ultimoCobro: ultimoGasto && ultimoCobro
        ? {
            id: ultimoCobro.id,
            gastoId: ultimoGasto.id,
            mesLabel: `${nombreMes(ultimoGasto.mes)} ${ultimoGasto.anio}`,
            monto: ultimoCobro.monto,
            estado: ultimoCobro.estado,
            moroso: esMoroso(ultimoCobro.estado, ultimoGasto.fechaVencimiento, ahora),
          }
        : null,
    };
  });

  // Mes seleccionado: query ?gasto=, o el más reciente.
  const gastoSeleccionadoId =
    (gastoQuery && gastosResumen.some((g) => g.id === gastoQuery) ? gastoQuery : null) ??
    gastosResumen[0]?.id ??
    null;

  const gastoDetalle = gastoSeleccionadoId
    ? await withRetry(() => getGastoComunDetalle(gastoSeleccionadoId, user.id), {
        onlyTransient: true,
      })
    : null;

  const gastosCronologico = [...gastosResumen].reverse();
  const idxCronologico = gastoSeleccionadoId
    ? gastosCronologico.findIndex((g) => g.id === gastoSeleccionadoId)
    : -1;
  const gastoAnteriorId = idxCronologico > 0 ? gastosCronologico[idxCronologico - 1].id : null;
  const gastoSiguienteId =
    idxCronologico >= 0 && idxCronologico < gastosCronologico.length - 1
      ? gastosCronologico[idxCronologico + 1].id
      : null;

  const importBatches = await withRetry(
    () =>
      prisma.importBatch.findMany({
        where: { condominioId: id },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    { onlyTransient: true }
  );

  return (
    <>
      <PageHeader
        title={condominio.nombre}
        subtitle={[condominio.direccion, condominio.comuna, condominio.region].filter(Boolean).join(", ")}
        titleAside={
          <SelectorEdificio
            edificioActualId={id}
            edificios={edificiosUsuario.map((e) => ({
              id: e.id,
              nombre: e.nombre,
              comuna: e.comuna,
              unidades: e._count.unidades,
            }))}
          />
        }
        action={
          <MenuEdificio
            items={[
              { href: `/edificios/${id}/comunicados`, label: "📢 Comunicados" },
              { href: `/edificios/${id}/solicitudes`, label: "🛠 Solicitudes" },
              { href: `/edificios/${id}/espacios`, label: "🏕 Espacios" },
              { href: `/edificios/${id}/multas`, label: "⚖ Multas" },
              { href: `/edificios/${id}/votaciones`, label: "🗳 Votaciones" },
              { href: `/edificios/${id}/conciliacion`, label: "🏦 Conciliación Bancaria" },
              { href: `/edificios/${id}/coeficientes`, label: "Coeficientes" },
              { href: `/edificios/${id}/editar`, label: "Editar" },
            ]}
          />
        }
      />

      <div className="space-y-6">
        <TablaMaestraUnidades
          condominioId={id}
          unidades={filasMaestras}
          emailHabilitado={emailConfigurado()}
          esDemo={user.esDemo || condominio.esDemo}
        />

        {iaImportConfigurada() && (
          <details className="group rounded-lg border border-blue-200 bg-white shadow-sm">
            <summary className="flex cursor-pointer list-none flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-gray-900">Importar Excel con IA</p>
                <p className="mt-0.5 text-xs text-gray-500">
                  Sube una planilla real cuando necesites crear unidades, residentes, coeficientes o gastos.
                </p>
              </div>
              <span className="text-xs font-medium text-blue-700 group-open:hidden">Abrir importador</span>
              <span className="hidden text-xs font-medium text-gray-500 group-open:inline">Ocultar importador</span>
            </summary>
            <div className="border-t border-blue-100 p-4">
              <ImportarConIA condominioId={id} />
            </div>
          </details>
        )}

        {/* Legacy panel removed after dashboard merge
        <section aria-labelledby="panel-edificio-heading" className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-gray-100 bg-gray-50/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Panel del edificio</p>
              <h2 id="panel-edificio-heading" className="mt-1 text-lg font-bold text-gray-900">
                Estado operativo
              </h2>
            </div>
            <Link
              href={`/edificios/${id}/editar`}
              className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "shrink-0")}
            >
              Editar edificio
            </Link>
          </div>

          <div className="grid lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <DashboardMetric
                  label="Mes activo"
                  value={gastoActivoResumen ? `${nombreMesCorto(gastoActivoResumen.mes)} ${gastoActivoResumen.anio}` : "Sin cobro"}
                  detail={
                    gastoActivoResumen
                      ? gastoActivoResumen.pendiente > 0
                        ? `${formatCLP(gastoActivoResumen.pendiente)} pendiente`
                        : "100% pagado"
                      : "Crea el primer gasto común"
                  }
                  tone={gastoActivoResumen?.pendiente ? "amber" : "green"}
                />
                <DashboardMetric
                  label="Recaudado histórico"
                  value={formatCLP(totalRecaudado)}
                  detail={`${gastosResumen.length} período${gastosResumen.length !== 1 ? "s" : ""} · ${mesesConPendiente} con pendiente`}
                />
              </div>
            </div>

            <aside className="border-t border-gray-100 bg-gray-50/50 p-4 lg:border-l lg:border-t-0">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Datos de pago</p>
                  <p className="mt-1 text-sm font-semibold text-gray-900">
                    {tieneDatosPago ? condominio.banco ?? "Cuenta configurada" : "Cuenta pendiente"}
                  </p>
                </div>
                <Link
                  href={`/edificios/${id}/editar`}
                  className="shrink-0 text-xs font-medium text-blue-600 transition hover:text-blue-800"
                >
                  {tieneDatosPago ? "Editar" : "Agregar"}
                </Link>
              </div>
              {tieneDatosPago ? (
                <div className="mt-3 space-y-2 text-sm text-gray-600">
                  <p>
                    {[condominio.tipoCuenta, condominio.numeroCuenta ? `N° ${condominio.numeroCuenta}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {condominio.nombreTitular && (
                    <p className="text-xs text-gray-500">
                      {condominio.nombreTitular}
                      {condominio.rutTitular ? ` · ${condominio.rutTitular}` : ""}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-sm text-amber-700">
                  Agrega la cuenta para que colillas y avisos incluyan dónde transferir.
                </p>
              )}
            </aside>
          </div>
        </section>

        */}
        <section aria-labelledby="gastos-heading" id="gastos" className="space-y-3">
          <h2 id="gastos-heading" className="sr-only">Cobro mensual y entregas</h2>

          {gastosResumen.length === 0 ? (
            <EmptyState
              icon="📄"
              title="No hay cobros todavía"
              description={
                unidades.length === 0
                  ? "Primero agrega unidades, luego podrás generar el cobro mensual."
                  : "Crea el gasto común del mes para empezar a registrar pagos."
              }
              action={
                unidades.length > 0 ? (
                  <Link href={`/edificios/${id}/cobro/nuevo`} className={buttonVariants()}>
                    Crear gasto común
                  </Link>
                ) : undefined
              }
            />
          ) : gastoDetalle && gastoDetalle.condominioId === id ? (
            <GastoComunPanel
              gasto={gastoDetalle}
              edificioId={id}
              gastoAnteriorId={gastoAnteriorId}
              gastoSiguienteId={gastoSiguienteId}
              periodos={gastosResumen.map((g) => ({
                id: g.id,
                mes: g.mes,
                anio: g.anio,
                recaudado: g.recaudado,
                pendiente: g.pendiente,
              }))}
              compactHeader
            />
          ) : (
            <EmptyState
              icon="📄"
              title="No se encontró el cobro"
              description="Elige otro mes de la lista o crea un gasto nuevo."
            />
          )}
        </section>

        <HistorialImportaciones condominioId={id} initialBatches={importBatches} />

      </div>
    </>
  );
}
