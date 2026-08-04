import Link from "next/link";
import { emailConfigurado } from "@/lib/email";
import type { getGastoComunDetalle } from "@/lib/data";
import { ExportarColillas } from "@/components/cobros/exportar-colillas";
import { TablaPartidas } from "@/components/cobros/tabla-partidas";
import { buttonVariants } from "@/components/ui/button";
import { construirMensajeMoroso, linkWhatsApp, type DatosAviso } from "@/lib/avisos";
import { cn, formatCLP, formatFecha, nombreMes, esMoroso, telefonoParaWhatsApp } from "@/lib/utils";

/** Compatible con el retorno de getGastoComunDetalle. */
export type GastoParaPanel = NonNullable<Awaited<ReturnType<typeof getGastoComunDetalle>>>;

export type PeriodoResumen = {
  id: string;
  mes: number;
  anio: number;
  recaudado: number;
  pendiente: number;
};

/**
 * Panel operativo del gasto común de un mes: KPIs, colillas, partidas, cobros y avisos.
 * Pensado para vivir dentro de la ficha del edificio.
 */
export function GastoComunPanel({
  gasto,
  edificioId,
  gastoAnteriorId,
  gastoSiguienteId,
  periodos = [],
  compactHeader = false,
}: {
  gasto: GastoParaPanel;
  edificioId: string;
  gastoAnteriorId?: string | null;
  gastoSiguienteId?: string | null;
  /** Lista de períodos del edificio para el selector de mes. */
  periodos?: PeriodoResumen[];
  /** Si true, omite el encabezado grande (el mes ya se elige afuera). */
  compactHeader?: boolean;
}) {
  const ahora = new Date();
  const emailOn = emailConfigurado();
  const condo = gasto.condominio;
  const gastoId = gasto.id;

  const recaudado = gasto.cobros.filter((c) => c.estado === "PAGADO").reduce((s, c) => s + c.monto, 0);
  const pendiente = gasto.cobros.filter((c) => c.estado === "PENDIENTE").reduce((s, c) => s + c.monto, 0);
  const total = recaudado + pendiente;
  const pctPagado = total > 0 ? Math.round((recaudado / total) * 100) : 0;
  const morosos = gasto.cobros.filter((c) => esMoroso(c.estado, gasto.fechaVencimiento, ahora)).length;
  const pagados = gasto.cobros.filter((c) => c.estado === "PAGADO").length;
  const pendientes = gasto.cobros.length - pagados;
  const partidasTotal = gasto.partidas.reduce((s, p) => s + p.monto, 0);
  const vencido = Boolean(
    pendiente > 0 && gasto.fechaVencimiento && new Date(gasto.fechaVencimiento).getTime() < ahora.getTime()
  );
  const estadoMes = pendiente === 0 ? "Mes pagado" : vencido ? "Vencido" : "En cobranza";
  const estadoMesClass =
    pendiente === 0
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : vencido
        ? "bg-red-50 text-red-700 ring-red-200"
        : "bg-amber-50 text-amber-700 ring-amber-200";

  const filas = gasto.cobros.map((c) => {
    const residente = c.unidad.residente;
    const datos: DatosAviso = {
      residenteNombre: residente?.nombre ?? "vecino/a",
      condominioNombre: condo.nombre,
      unidadNumero: c.unidad.numero,
      mes: gasto.mes,
      anio: gasto.anio,
      monto: c.monto,
      montoCuota: c.montoCuota,
      montoFondo: c.montoFondo,
      saldoAnterior: c.saldoAnterior,
      interes: c.interes,
      montoMultas: c.montoMultas,
      fechaVencimiento: gasto.fechaVencimiento,
      banco: condo.banco,
      tipoCuenta: condo.tipoCuenta,
      numeroCuenta: condo.numeroCuenta,
      nombreTitular: condo.nombreTitular,
      rutTitular: condo.rutTitular,
    };
    const desglose =
      c.montoFondo > 0 || c.saldoAnterior > 0 || c.interes > 0 || c.montoMultas > 0
        ? [
            `Cuota ${formatCLP(c.montoCuota)}`,
            c.montoFondo > 0 ? `Fondo ${formatCLP(c.montoFondo)}` : null,
            c.saldoAnterior > 0 ? `Saldo ant. ${formatCLP(c.saldoAnterior)}` : null,
            c.interes > 0 ? `Interés ${formatCLP(c.interes)}` : null,
            c.montoMultas > 0 ? `Multas ${formatCLP(c.montoMultas)}` : null,
          ]
            .filter(Boolean)
            .join(" + ")
        : null;
    return {
      id: c.id,
      unidadId: c.unidad.id,
      numero: c.unidad.numero,
      piso: c.unidad.piso,
      residenteNombre: residente?.nombre ?? null,
      monto: c.monto,
      desglose,
      estado: c.estado,
      moroso: esMoroso(c.estado, gasto.fechaVencimiento, ahora),
      tieneEmail: Boolean(residente?.email),
      tieneWhatsApp: Boolean(telefonoParaWhatsApp(residente?.telefono)),
      medioEntrega: residente?.medioEntrega ?? ("IMPRESO" as const),
      waLink: c.estado === "PENDIENTE" ? linkWhatsApp(residente?.telefono, construirMensajeMoroso(datos)) : null,
      ultimoAviso: c.avisos[0] ?? null,
    };
  });

  const filasExport = filas.map((f) => ({
    cobroId: f.id,
    unidadId: f.unidadId,
    numero: f.numero,
    residenteNombre: f.residenteNombre,
    monto: f.monto,
    estado: f.estado,
    moroso: f.moroso,
    medioEntrega: f.medioEntrega,
    tieneEmail: f.tieneEmail,
    tieneWhatsApp: f.tieneWhatsApp,
  }));

  const accionesExport = (
    <>
      <a href={`/edificios/${edificioId}/cobro/${gastoId}/exportar/pdf`} className={buttonVariants({ size: "sm" })}>
        PDF
      </a>
      <a
        href={`/edificios/${edificioId}/cobro/${gastoId}/exportar`}
        className={buttonVariants({ variant: "secondary", size: "sm" })}
      >
        Excel
      </a>
      <Link
        href={`/edificios/${edificioId}/cobro/${gastoId}/editar`}
        className={buttonVariants({ variant: "secondary", size: compactHeader ? "sm" : "md" })}
      >
        Editar
      </Link>
    </>
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50/70 shadow-card">
      {!compactHeader && (
        <div className="flex flex-col gap-3 border-b border-gray-100 bg-gray-50/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              Gastos comunes · {nombreMes(gasto.mes)} {gasto.anio}
            </h2>
            {gasto.fechaVencimiento && (
              <p className="mt-0.5 text-sm text-gray-500">Vence el {formatFecha(gasto.fechaVencimiento)}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {gastoAnteriorId != null && (
              <Link
                href={`/edificios/${edificioId}?gasto=${gastoAnteriorId}#gastos`}
                className={buttonVariants({ variant: "secondary", size: "sm" })}
                title="Mes anterior"
              >
                ←
              </Link>
            )}
            {gastoSiguienteId != null && (
              <Link
                href={`/edificios/${edificioId}?gasto=${gastoSiguienteId}#gastos`}
                className={buttonVariants({ variant: "secondary", size: "sm" })}
                title="Mes siguiente"
              >
                →
              </Link>
            )}
            {accionesExport}
          </div>
        </div>
      )}

      {compactHeader && (
        <div className="relative z-10 flex flex-col gap-5 rounded-t-2xl border-b border-slate-200 bg-gradient-to-br from-white via-white to-blue-50/70 px-5 py-5 lg:flex-row lg:items-end lg:justify-between sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Cobro mensual</p>
              <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset", estadoMesClass)}>
                {estadoMes}
              </span>
            </div>

            <div className="mt-2 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                  {nombreMes(gasto.mes)} {gasto.anio}
                </h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-slate-500">
                  <span>{gasto.cobros.length} unidades emitidas</span>
                  {gasto.fechaVencimiento && (
                    <>
                      <span aria-hidden>·</span>
                      <span className={vencido ? "font-medium text-red-600" : undefined}>
                        Vence {formatFecha(gasto.fechaVencimiento)}
                      </span>
                    </>
                  )}
                </p>
              </div>

              {periodos.length > 0 && (
                <details className="group relative w-full shrink-0 sm:w-56">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-blue-300 hover:shadow-md [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center gap-2">
                      <CalendarIcon />
                      Cambiar mes
                    </span>
                    <ChevronIcon />
                  </summary>
                  <div
                    className="absolute left-0 right-0 z-30 mt-2 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
                    role="listbox"
                    aria-label="Meses de gasto común"
                  >
                    {periodos.map((p) => {
                      const activo = p.id === gasto.id;
                      const totalMes = p.recaudado + p.pendiente;
                      const pct = totalMes > 0 ? Math.round((p.recaudado / totalMes) * 100) : 0;
                      return (
                        <Link
                          key={p.id}
                          href={`/edificios/${edificioId}?gasto=${p.id}#gastos`}
                          role="option"
                          aria-selected={activo}
                          className={cn(
                            "flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm transition",
                            activo
                              ? "bg-blue-50 font-semibold text-blue-700 ring-1 ring-blue-200"
                              : "text-slate-700 hover:bg-slate-50"
                          )}
                        >
                          <span>{nombreMes(p.mes)} {p.anio}</span>
                          <span className={cn("text-[11px] font-medium", activo ? "text-blue-600" : "text-slate-400")}>
                            {pct}% pagado
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </details>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {gastoAnteriorId != null && (
              <Link
                href={`/edificios/${edificioId}?gasto=${gastoAnteriorId}#gastos`}
                className={buttonVariants({ variant: "secondary", size: "sm" })}
                title="Mes anterior"
              >
                Anterior
              </Link>
            )}
            {gastoSiguienteId != null && (
              <Link
                href={`/edificios/${edificioId}?gasto=${gastoSiguienteId}#gastos`}
                className={buttonVariants({ variant: "secondary", size: "sm" })}
                title="Mes siguiente"
              >
                Siguiente
              </Link>
            )}
            {accionesExport}
          </div>
        </div>
      )}

      <div className="space-y-4 p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-5 text-white shadow-lg shadow-slate-950/10 sm:p-6">
            <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-blue-500/20 blur-3xl" />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-200">Recaudación del mes</p>
                <p className="mt-2 text-4xl font-bold tabular-nums sm:text-5xl">{pctPagado}%</p>
                <p className="mt-1.5 text-sm text-slate-300">
                  {pagados} pagado{pagados !== 1 ? "s" : ""} · {pendientes} pendiente{pendientes !== 1 ? "s" : ""}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-xs text-slate-400">Total emitido</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{formatCLP(total)}</p>
              </div>
            </div>
            <div className="relative mt-5 h-2.5 overflow-hidden rounded-full bg-white/10 ring-1 ring-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300" style={{ width: `${pctPagado}%` }} />
            </div>
            <div className="relative mt-5 grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-slate-400">Recaudado</p>
                <p className="mt-0.5 text-lg font-semibold text-emerald-200 tabular-nums">{formatCLP(recaudado)}</p>
              </div>
              <div className="border-l border-white/10 pl-4">
                <p className="text-slate-400">Por recaudar</p>
                <p className="mt-0.5 text-lg font-semibold text-amber-200 tabular-nums">{formatCLP(pendiente)}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className={cn("col-span-2 rounded-2xl border p-4", morosos > 0 ? "border-red-200 bg-red-50" : "border-emerald-200 bg-emerald-50")}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className={cn("text-xs font-semibold uppercase tracking-wide", morosos > 0 ? "text-red-600" : "text-emerald-600")}>
                    {morosos > 0 ? "Requiere seguimiento" : "Cobranza al día"}
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-slate-950 tabular-nums">{formatCLP(pendiente)}</p>
                  <p className="mt-1 text-xs text-slate-600">{morosos} moroso{morosos !== 1 ? "s" : ""} · {pendientes} cobro{pendientes !== 1 ? "s" : ""} pendiente{pendientes !== 1 ? "s" : ""}</p>
                </div>
                <span className={cn("rounded-full p-2", morosos > 0 ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700")}>
                  <AlertIcon />
                </span>
              </div>
            </div>
            <ResumenDato label="Partidas" value={gasto.partidas.length} detail={formatCLP(partidasTotal)} />
            <ResumenDato label="Colillas" value={filasExport.length} detail="listas para entregar" />
          </div>
        </div>

        {!condo.numeroCuenta && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span className="mt-0.5 rounded-full bg-amber-100 p-1.5 text-amber-700"><AlertIcon /></span>
            <div>
              <p className="font-semibold">Faltan los datos para transferir</p>
              <p className="mt-0.5 text-amber-800">
                Los avisos y colillas no mostrarán una cuenta de pago.{" "}
                <Link href={`/edificios/${edificioId}/editar`} className="font-semibold underline underline-offset-2">
                  Agregar datos de pago
                </Link>
              </p>
            </div>
          </div>
        )}

        <details open className="group rounded-xl border border-slate-200 bg-white shadow-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 sm:px-5 [&::-webkit-details-marker]:hidden">
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-blue-50 p-2 text-blue-700"><DeliveryIcon /></span>
              <div>
                <p className="text-sm font-semibold text-slate-950">Preparar entregas</p>
                <p className="text-xs text-slate-500">Filtra, imprime o envía las {filasExport.length} colillas del mes.</p>
              </div>
            </div>
            <ChevronIcon />
          </summary>
          <div className="border-t border-slate-100 p-4 sm:p-5">
            <ExportarColillas
              edificioId={edificioId}
              gastoId={gastoId}
              totalUnidades={gasto.cobros.length}
              filas={filasExport}
              emailHabilitado={emailOn}
            />
          </div>
        </details>

        {gasto.partidas.length > 0 && (
          <details open={gasto.partidas.length <= 4} className="group rounded-xl border border-slate-200 bg-white shadow-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 sm:px-5 [&::-webkit-details-marker]:hidden">
              <div className="flex items-center gap-3">
                <span className="rounded-lg bg-violet-50 p-2 text-violet-700"><ReceiptIcon /></span>
                <div>
                  <p className="text-sm font-semibold text-slate-950">Partidas y respaldos</p>
                  <p className="text-xs text-slate-500">{gasto.partidas.length} partidas · {formatCLP(partidasTotal)} distribuido.</p>
                </div>
              </div>
              <ChevronIcon />
            </summary>
            <TablaPartidas
              partidas={gasto.partidas.map((p) => ({
                id: p.id,
                descripcion: p.descripcion,
                categoria: p.categoria,
                monto: p.monto,
                esquemaNombre: p.esquema?.nombre ?? null,
                comprobantes: p.comprobantes,
              }))}
            />
          </details>
        )}

      </div>
    </section>
  );
}

function ResumenDato({
  label,
  value,
  detail,
  tone = "gray",
}: {
  label: string;
  value: number | string;
  detail?: string;
  tone?: "gray" | "green" | "red";
}) {
  const toneClass = {
    gray: "border-gray-200 bg-gray-50 text-gray-900",
    green: "border-emerald-200 bg-emerald-50 text-emerald-800",
    red: "border-red-200 bg-red-50 text-red-800",
  }[tone];

  return (
    <div className={`rounded-xl border p-3.5 ${toneClass}`}>
      <p className="text-xs font-medium opacity-70">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums">{value}</p>
      {detail && <p className="mt-0.5 text-xs opacity-70">{detail}</p>}
    </div>
  );
}

function CalendarIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.8"><path d="M7 3v3m10-3v3M4.5 9.5h15M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z" /></svg>;
}

function ChevronIcon() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0 fill-none stroke-current text-slate-400 transition-transform group-open:rotate-180" strokeWidth="1.8"><path d="m6 8 4 4 4-4" /></svg>;
}

function AlertIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.8"><path d="M12 8v5m0 3.5v.5M10.3 4.4 3 18a1 1 0 0 0 .9 1.5h16.2A1 1 0 0 0 21 18L13.7 4.4a1.9 1.9 0 0 0-3.4 0Z" /></svg>;
}

function DeliveryIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.8"><path d="M3 6.5h11v11H3zM14 10h4l3 3v4.5h-7zM7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" /></svg>;
}

function ReceiptIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.8"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6m-6 4h4" /></svg>;
}
