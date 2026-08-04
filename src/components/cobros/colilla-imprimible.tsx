import Image from "next/image";
import type { ReactNode } from "react";
import type { ColillaArgs } from "@/lib/pdf-colilla";
import { formatCLP, formatFecha, nombreMes } from "@/lib/utils";

function ultimoDiaMes(mes: number, anio: number): number {
  return new Date(anio, mes, 0).getDate();
}

function rangoPeriodo(mes: number, anio: number): string {
  const mesNombre = nombreMes(mes).toLowerCase();
  return `1 ${mesNombre} – ${ultimoDiaMes(mes, anio)} ${mesNombre} ${anio}`;
}

function folioColilla(mes: number, anio: number, unidadNumero: string): string {
  return `${mes}-${anio}-${unidadNumero}`;
}

function MarcaCondoSync({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Image src="/logo.svg" alt="CondoSync" width={compact ? 24 : 28} height={compact ? 24 : 28} className="rounded-md" />
      {!compact && <span className="text-xs font-medium tracking-tight text-slate-500">CondoSync</span>}
    </div>
  );
}

function FilaMonto({
  izq,
  der,
  sub,
  categoria,
  total,
}: {
  izq: string;
  der: string;
  sub?: boolean;
  categoria?: boolean;
  total?: boolean;
}) {
  if (total) {
    return (
      <tr className="border-t border-slate-300 bg-slate-50">
        <td className="px-3 py-2 text-xs font-semibold text-slate-900">{izq}</td>
        <td className="px-3 py-2 text-right text-xs font-semibold tabular-nums text-slate-900">{der}</td>
      </tr>
    );
  }
  if (categoria) {
    return (
      <tr className="bg-slate-50/90">
        <td className="px-3 py-1.5 text-[11px] font-semibold text-slate-600">{izq}</td>
        <td className="px-3 py-1.5 text-right text-[11px] font-semibold tabular-nums text-slate-700">{der}</td>
      </tr>
    );
  }
  return (
    <tr className="border-b border-slate-100 last:border-0">
      <td className={`px-3 py-1.5 ${sub ? "pl-5 text-[11px] text-slate-500" : "text-xs text-slate-700"}`}>{izq}</td>
      <td className={`px-3 py-1.5 text-right tabular-nums ${sub ? "text-[11px] text-slate-600" : "text-xs text-slate-900"}`}>
        {der}
      </td>
    </tr>
  );
}

function TablaDetalle({ children }: { children: ReactNode }) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
          <th className="px-3 py-1 text-left font-medium">Concepto</th>
          <th className="px-3 py-1 text-right font-medium">Monto</th>
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

function TituloSeccion({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{children}</h2>;
}

/** Vista HTML de colillas para imprimir desde el navegador (Ctrl+P). */
export function ColillaImprimible({
  colillas,
  condominioNombre,
  embed = false,
}: {
  colillas: ColillaArgs[];
  condominioNombre: string;
  embed?: boolean;
}) {
  return (
    <div className={`colilla-print-root text-slate-900 ${embed ? "bg-white" : "bg-slate-50"}`}>
      <style>{`
        @media print {
          .colilla-print-root { padding: 0; background: white; }
          .colilla-page { page-break-after: always; break-after: page; box-shadow: none !important; border: none !important; }
          .colilla-page:last-child { page-break-after: auto; }
          @page { size: letter; margin: 0.55in; }
        }
        @media screen {
          .colilla-page {
            max-width: 8.5in;
            margin: 0 auto ${embed ? "0" : "1.5rem"};
            border-radius: ${embed ? "0" : "8px"};
            overflow: hidden;
            box-shadow: ${embed ? "none" : "0 1px 8px rgba(15, 23, 42, 0.06)"};
          }
        }
      `}</style>

      {colillas.map((c, i) => {
        const periodo = `${nombreMes(c.gasto.mes)} ${c.gasto.anio}`;
        const folio = folioColilla(c.gasto.mes, c.gasto.anio, c.unidad.numero);
        const pagado = c.cobro.estado === "PAGADO";
        const multas = c.multasDetalle ?? [];

        return (
          <article key={`${c.unidad.numero}-${i}`} className="colilla-page border border-slate-200 bg-white">
            <header className="border-b border-slate-200 px-6 py-4">
              <div className="flex items-start justify-between gap-4">
                <MarcaCondoSync />
                <span className="text-[10px] text-slate-400">Folio {folio}</span>
              </div>
              <h1 className="mt-3 text-lg font-semibold tracking-tight text-slate-900">Gasto común · {periodo}</h1>
            </header>

            <div className="px-6 py-5">
              <div className="grid grid-cols-2 gap-6 text-xs text-slate-600">
                <div>
                  <p className="font-medium text-slate-900">{condominioNombre}</p>
                  <p className="mt-0.5">
                    {c.condominio.direccion}, {c.condominio.comuna}
                  </p>
                  {c.condominio.rutTitular && <p className="mt-0.5 text-slate-400">RUT {c.condominio.rutTitular}</p>}
                </div>
                <div>
                  <p className="font-medium text-slate-900">
                    Unidad {c.unidad.numero}
                    {c.unidad.piso != null && <span className="text-slate-500"> · Piso {c.unidad.piso}</span>}
                  </p>
                  {c.residenteNombre && <p className="mt-0.5">{c.residenteNombre}</p>}
                  {c.coeficientePct && <p className="mt-0.5 text-slate-500">Coef. {c.coeficientePct}</p>}
                  <p className="mt-0.5 text-slate-400">{rangoPeriodo(c.gasto.mes, c.gasto.anio)}</p>
                </div>
              </div>

              <section className="mt-5 border-l-4 border-blue-500 bg-slate-50 px-4 py-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Total a pagar</p>
                    <p className={`mt-0.5 text-2xl font-semibold tabular-nums ${pagado ? "text-emerald-700" : "text-slate-900"}`}>
                      {formatCLP(c.cobro.monto)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">Emitido {formatFecha(c.emitidoEn)}</p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        pagado ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {pagado ? "Pagado" : "Pendiente"}
                    </span>
                    {c.gasto.fechaVencimiento && (
                      <p className="mt-2 text-[11px] text-slate-500">Vence {formatFecha(c.gasto.fechaVencimiento)}</p>
                    )}
                  </div>
                </div>
              </section>

              <section className="mt-5">
                <TituloSeccion>Detalle de su cobro</TituloSeccion>
                <TablaDetalle>
                  <FilaMonto izq="Gasto común del mes (cuota base)" der={formatCLP(c.cobro.montoCuota)} />
                  {c.cobro.montoFondo > 0 && <FilaMonto izq="Fondo de reserva" der={formatCLP(c.cobro.montoFondo)} />}
                  {c.cobro.saldoAnterior > 0 && (
                    <FilaMonto izq="Saldo anterior impago" der={formatCLP(c.cobro.saldoAnterior)} />
                  )}
                  {c.cobro.interes > 0 && <FilaMonto izq="Interés por mora" der={formatCLP(c.cobro.interes)} />}
                  {c.cobro.montoMultas > 0 && (
                    <>
                      <FilaMonto izq="Multas" der={formatCLP(c.cobro.montoMultas)} />
                      {multas.map((m, j) => (
                        <FilaMonto key={j} izq={m.motivo} der={formatCLP(m.monto)} sub />
                      ))}
                    </>
                  )}
                  <FilaMonto izq="Total su unidad" der={formatCLP(c.cobro.monto)} total />
                </TablaDetalle>
              </section>

              <section className="mt-5">
                <TituloSeccion>Gastos del edificio</TituloSeccion>
                {c.partidasAgrupadas.length === 0 ? (
                  <p className="text-xs text-slate-400">Sin partidas registradas para este período.</p>
                ) : (
                  <TablaDetalle>
                    {c.partidasAgrupadas.flatMap((grupo) => [
                      <FilaMonto
                        key={`${grupo.categoria}-head`}
                        izq={grupo.categoria}
                        der={formatCLP(grupo.subtotal)}
                        categoria
                      />,
                      ...grupo.items.map((item, j) => (
                        <FilaMonto
                          key={`${grupo.categoria}-${j}`}
                          izq={item.descripcion}
                          der={formatCLP(item.monto)}
                          sub
                        />
                      )),
                    ])}
                    <FilaMonto izq="Total gasto común edificio" der={formatCLP(c.totalPartidas)} total />
                  </TablaDetalle>
                )}
              </section>

              {c.partidasPorCategoria.length > 1 && (
                <section className="mt-5">
                  <TituloSeccion>Resumen por categoría</TituloSeccion>
                  <TablaDetalle>
                    {c.partidasPorCategoria.map((cat) => (
                      <FilaMonto key={cat.categoria} izq={cat.categoria} der={formatCLP(cat.total)} />
                    ))}
                  </TablaDetalle>
                </section>
              )}

              <section className="mt-5">
                <TituloSeccion>Instrucciones de pago</TituloSeccion>
                <div className="rounded-md border border-slate-200 px-3 py-2.5 text-xs text-slate-600">
                  {!c.condominio.numeroCuenta ? (
                    <p>Coordine el pago con la administración del edificio.</p>
                  ) : (
                    <div className="space-y-1">
                      {c.condominio.banco && <p>Banco: {c.condominio.banco}</p>}
                      <p className="font-medium text-slate-900">
                        {c.condominio.tipoCuenta
                          ? `${c.condominio.tipoCuenta} N° ${c.condominio.numeroCuenta}`
                          : `Cuenta N° ${c.condominio.numeroCuenta}`}
                      </p>
                      {c.condominio.nombreTitular && <p>Titular: {c.condominio.nombreTitular}</p>}
                      {c.condominio.rutTitular && <p>RUT titular: {c.condominio.rutTitular}</p>}
                      <p className="text-slate-400">Envíe el comprobante a la administración tras pagar.</p>
                    </div>
                  )}
                  {c.gasto.fechaVencimiento && (
                    <p className="mt-2 font-medium text-slate-700">
                      Fecha límite: {formatFecha(c.gasto.fechaVencimiento)}
                    </p>
                  )}
                  {c.linkPagoQr && !pagado && (
                    <p className="mt-2 text-[11px] text-slate-500">
                      Pago en línea:{" "}
                      <a href={c.linkPagoQr} className="break-all text-blue-600 underline">
                        {c.linkPagoQr}
                      </a>
                    </p>
                  )}
                </div>
              </section>

              <footer className="mt-10 grid grid-cols-[1fr_auto_1fr] items-end gap-4 border-t border-slate-200 pt-6">
                <div>
                  <MarcaCondoSync compact />
                  <p className="mt-2 text-[10px] text-slate-400">Ley 21.442 · Copropiedad Inmobiliaria</p>
                  <p className="text-[10px] text-slate-400">Portal de residentes · estado de cuenta</p>
                </div>
                <div className="min-w-[4rem]" aria-hidden />
                <div className="flex w-48 flex-col items-center justify-self-end">
                  <div className="flex h-16 w-full items-end justify-center pb-1">
                    {c.firmaUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={c.firmaUrl}
                        alt="Firma administración"
                        className="max-h-16 max-w-full object-contain"
                      />
                    ) : null}
                  </div>
                  <div className="w-full border-t border-slate-300 pt-1 text-center text-[10px] text-slate-400">
                    Firma administración
                  </div>
                </div>
              </footer>
            </div>
          </article>
        );
      })}
    </div>
  );
}