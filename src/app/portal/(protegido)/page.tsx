import Link from "next/link";
import type { Metadata } from "next";
import { requireResidente } from "@/lib/residente-session";
import { prisma } from "@/lib/prisma";
import { getEstadoCuentaPortal, getComunicadosParaUnidad } from "@/lib/data";
import { withRetry } from "@/lib/retry";
import { mercadoPagoConfigurado } from "@/lib/mercadopago";
import { webpayEsProduccion } from "@/lib/webpay";
import { BotonPagoMercadoPago } from "@/components/cobros/boton-pago-mercadopago";
import { BotonPagoWebpay } from "@/components/cobros/boton-pago-webpay";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { formatCLP, formatFecha, nombreMes, esMoroso, deudaVigente } from "@/lib/utils";
import { categoriaPartidaLabel } from "@/lib/partidas";

export const metadata: Metadata = { title: "Mi portal — CondoSync" };

export default async function PortalPage() {
  const residente = await requireResidente();
  const [unidad, comunicados, multasPendientes] = await Promise.all([
    getEstadoCuentaPortal(residente.unidad.id),
    getComunicadosParaUnidad(residente.unidad.condominio.id, residente.unidad.id),
    withRetry(() =>
      prisma.multa.findMany({
        where: { unidadId: residente.unidad.id, estado: "PENDIENTE" },
        select: { id: true, motivo: true, monto: true },
        orderBy: { createdAt: "desc" },
      })
    ),
  ]);
  if (!unidad) return null; // no debería pasar: la unidad viene de la propia sesión

  const ahora = new Date();
  // El último cobro ya arrastra la deuda de meses anteriores: sumar todos los pendientes duplicaría.
  const deuda = deudaVigente(unidad.cobros);
  const proximoVencido = unidad.cobros.find((c) => esMoroso(c.estado, c.gastoComun.fechaVencimiento, ahora));
  const pagoOn = mercadoPagoConfigurado();
  const webpayProd = webpayEsProduccion();

  return (
    <div className="space-y-8">
      {/* Estado de cuenta */}
      <section>
        <h1 className="mb-4 text-xl font-bold text-gray-900">Tu estado de cuenta</h1>
        <Card>
          <CardBody className="p-5">
            <p className="text-xs text-gray-400">Deuda actual</p>
            <p className={`mt-1 text-2xl font-bold ${deuda > 0 ? "text-red-600" : "text-green-600"}`}>
              {deuda > 0 ? formatCLP(deuda) : "Al día ✓"}
            </p>
            {proximoVencido && (
              <p className="mt-1 text-xs text-amber-600">
                Venció el {formatFecha(proximoVencido.gastoComun.fechaVencimiento!)}
              </p>
            )}
            {unidad.condominio.numeroCuenta && deuda > 0 && (
              <div className="mt-4 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
                <p className="font-medium text-gray-700">Datos para transferir:</p>
                <p>{unidad.condominio.banco} · {unidad.condominio.tipoCuenta} N° {unidad.condominio.numeroCuenta}</p>
                <p>Titular: {unidad.condominio.nombreTitular} · RUT: {unidad.condominio.rutTitular}</p>
              </div>
            )}
          </CardBody>
        </Card>

        {multasPendientes.length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <p className="font-medium">⚖ Tienes {multasPendientes.length === 1 ? "una multa" : `${multasPendientes.length} multas`} por cobrar:</p>
            <ul className="mt-1 space-y-0.5">
              {multasPendientes.map((m) => (
                <li key={m.id}>
                  {m.motivo} — <span className="font-semibold">{formatCLP(m.monto)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs">Se incluirá en tu próximo gasto común.</p>
          </div>
        )}

        {unidad.cobros.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="px-1 text-xs font-medium text-gray-400">
              Historial completo ({unidad.cobros.length} mes{unidad.cobros.length !== 1 ? "es" : ""})
            </p>
            {unidad.cobros.map((c) => (
              <div key={c.id} className="rounded-xl border border-gray-200 bg-white px-4 py-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-700">
                    {nombreMes(c.gastoComun.mes)} {c.gastoComun.anio}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-900">{formatCLP(c.monto)}</span>
                    {c.estado === "PAGADO" ? (
                      <Badge tono="verde">Pagado</Badge>
                    ) : esMoroso(c.estado, c.gastoComun.fechaVencimiento, ahora) ? (
                      <Badge tono="rojo">Moroso</Badge>
                    ) : (
                      <Badge tono="amarillo">Pendiente</Badge>
                    )}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2">
                  {c.estado === "PENDIENTE" && pagoOn && <BotonPagoMercadoPago cobroId={c.id} />}
                  {c.estado === "PENDIENTE" && <BotonPagoWebpay cobroId={c.id} modoPrueba={!webpayProd} />}
                  <a
                    href={`/portal/cobro/${c.id}/exportar/pdf`}
                    className="rounded-lg bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 transition hover:bg-gray-100"
                  >
                    PDF
                  </a>
                  <a
                    href={`/portal/cobro/${c.id}/exportar`}
                    className="rounded-lg bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 transition hover:bg-gray-100"
                  >
                    Excel
                  </a>
                </div>
                <details className="mt-3 rounded-lg bg-gray-50 px-3 py-2">
                  <summary className="cursor-pointer text-xs font-medium text-gray-700">Ver detalle y respaldos</summary>
                  <div className="mt-3 space-y-3">
                    <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
                      <div>
                        <dt className="text-gray-400">Cuota</dt>
                        <dd className="font-medium text-gray-800">{formatCLP(c.montoCuota)}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-400">Fondo</dt>
                        <dd className="font-medium text-gray-800">{formatCLP(c.montoFondo)}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-400">Saldo anterior</dt>
                        <dd className="font-medium text-gray-800">{formatCLP(c.saldoAnterior)}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-400">Interes</dt>
                        <dd className="font-medium text-gray-800">{formatCLP(c.interes)}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-400">Multas</dt>
                        <dd className="font-medium text-gray-800">{formatCLP(c.montoMultas)}</dd>
                      </div>
                    </dl>

                    <div className="border-t border-gray-200 pt-3">
                      <p className="mb-2 text-xs font-medium text-gray-500">Partidas del gasto comun</p>
                      <ul className="space-y-2">
                        {c.gastoComun.partidas.map((p) => (
                          <li key={p.id} className="rounded-md border border-gray-200 bg-white px-3 py-2">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-gray-800">{p.descripcion}</p>
                                <p className="text-[11px] text-gray-400">{categoriaPartidaLabel(p.categoria)}</p>
                              </div>
                              <span className="shrink-0 text-xs font-semibold text-gray-900">{formatCLP(p.monto)}</span>
                            </div>
                            {p.comprobantes.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {p.comprobantes.map((comprobante) => (
                                  <a
                                    key={comprobante.id}
                                    href={`/api/comprobantes/${comprobante.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="max-w-full truncate rounded-md bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 transition hover:bg-blue-100"
                                  >
                                    {comprobante.nombreArchivo}
                                  </a>
                                ))}
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </details>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Comunicados */}
      <section>
        <h2 className="mb-4 text-xl font-bold text-gray-900">Avisos y novedades</h2>
        {comunicados.length === 0 ? (
          <EmptyState icon="📢" title="Sin novedades por ahora" description="Aquí aparecerán los avisos de tu administrador." />
        ) : (
          <div className="space-y-3">
            {comunicados.map((c) => (
              <Card key={c.id}>
                <CardBody className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-gray-900">{c.titulo}</p>
                    <span className="shrink-0 text-xs text-gray-400">{formatFecha(c.createdAt)}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-gray-600">{c.mensaje}</p>
                </CardBody>
              </Card>
            ))}
          </div>
        )}
      </section>

      <p className="text-center text-xs text-gray-400">
        <Link href="/portal/perfil" className="font-medium text-blue-600 hover:underline">
          Editar mi perfil
        </Link>
      </p>
    </div>
  );
}
