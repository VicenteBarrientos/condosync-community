import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { requireUser, getSession } from "@/lib/session";
import { getUnidadEstadoCuenta } from "@/lib/data";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { GenerarCodigoAcceso } from "@/components/unidades/generar-codigo-acceso";
import { formatCLP, formatFecha, nombreMes, esMoroso, deudaVigente } from "@/lib/utils";

type Params = { id: string; unidadId: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { unidadId } = await params;
  const session = await getSession();
  if (!session?.user?.id) return { title: "CondoSync" };
  const u = await getUnidadEstadoCuenta(unidadId, session.user.id);
  return { title: u ? `Unidad ${u.numero} — ${u.condominio.nombre}` : "CondoSync" };
}

export default async function EstadoCuentaUnidadPage({ params }: { params: Promise<Params> }) {
  const { id, unidadId } = await params;
  const user = await requireUser();
  const unidad = await getUnidadEstadoCuenta(unidadId, user.id);
  if (!unidad || unidad.condominio.id !== id) notFound();

  const ahora = new Date();
  const anioActual = ahora.getFullYear();

  // El último cobro ya arrastra la deuda de meses anteriores: sumar todos los pendientes duplicaría.
  const deuda = deudaVigente(unidad.cobros);
  const pagadoAnio = unidad.cobros
    .filter((c) => c.estado === "PAGADO" && c.gastoComun.anio === anioActual)
    .reduce((s, c) => s + c.monto, 0);
  const mesesPendientes = unidad.cobros.filter((c) => c.estado === "PENDIENTE").length;

  const filas = unidad.cobros.map((c) => ({
    id: c.id,
    gastoId: c.gastoComun.id,
    mes: c.gastoComun.mes,
    anio: c.gastoComun.anio,
    monto: c.monto,
    desglose:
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
        : null,
    estado: c.estado,
    moroso: esMoroso(c.estado, c.gastoComun.fechaVencimiento, ahora),
    fechaPago: c.fechaPago,
    ultimoAviso: c.avisos[0] ?? null,
  }));

  return (
    <>
      <PageHeader
        title={`Unidad ${unidad.numero}`}
        subtitle={
          unidad.residente
            ? `${unidad.residente.nombre}${unidad.residente.telefono ? ` · ${unidad.residente.telefono}` : ""}${unidad.residente.email ? ` · ${unidad.residente.email}` : ""}`
            : "Sin residente registrado"
        }
        backHref={`/edificios/${id}`}
        backLabel={unidad.condominio.nombre}
        action={
          <Link
            href={`/edificios/${id}/unidades/${unidadId}/certificado`}
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            📄 Certificado
          </Link>
        }
      />

      {/* Resumen */}
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Card><CardBody className="p-4">
          <p className="text-xs text-gray-400">Deuda actual</p>
          <p className={`mt-1 text-lg font-bold ${deuda > 0 ? "text-red-600" : "text-green-600"}`}>
            {deuda > 0 ? formatCLP(deuda) : "Al día ✓"}
          </p>
          {mesesPendientes > 0 && (
            <p className="mt-0.5 text-xs text-gray-400">
              {mesesPendientes} mes{mesesPendientes !== 1 ? "es" : ""} pendiente{mesesPendientes !== 1 ? "s" : ""}
            </p>
          )}
        </CardBody></Card>
        <Card><CardBody className="p-4">
          <p className="text-xs text-gray-400">Pagado en {anioActual}</p>
          <p className="mt-1 text-lg font-bold text-gray-900">{formatCLP(pagadoAnio)}</p>
        </CardBody></Card>
        <Card className="col-span-2 lg:col-span-1"><CardBody className="p-4">
          <p className="text-xs text-gray-400">Historial</p>
          <p className="mt-1 text-lg font-bold text-gray-900">
            {filas.length} mes{filas.length !== 1 ? "es" : ""}
          </p>
        </CardBody></Card>
      </div>

      {unidad.residente?.email && (
        <div className="mb-8">
          <GenerarCodigoAcceso residenteId={unidad.residente.id} residenteNombre={unidad.residente.nombre} />
        </div>
      )}

      {/* Historial de cobros */}
      {filas.length === 0 ? (
        <EmptyState
          icon="📄"
          title="Sin cobros todavía"
          description="Cuando generes el gasto común del mes, el historial de esta unidad aparecerá aquí."
        />
      ) : (
        <div className="space-y-3">
          {filas.map((f) => (
            <Card key={f.id}>
              <CardBody className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/edificios/${id}?gasto=${f.gastoId}#gastos`}
                      className="font-semibold text-gray-900 hover:text-blue-600"
                    >
                      {nombreMes(f.mes)} {f.anio}
                    </Link>
                    {f.desglose && <p className="mt-0.5 text-xs text-gray-400">{f.desglose}</p>}
                    {f.estado === "PAGADO" && f.fechaPago && (
                      <p className="mt-0.5 text-xs text-gray-400">Pagado el {formatFecha(f.fechaPago)}</p>
                    )}
                    {f.estado === "PENDIENTE" && f.ultimoAviso && (
                      <p className="mt-0.5 text-xs text-gray-400">
                        Último aviso: {f.ultimoAviso.canal === "WHATSAPP" ? "WhatsApp" : "Email"} ·{" "}
                        {formatFecha(f.ultimoAviso.sentAt)}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-gray-900">{formatCLP(f.monto)}</p>
                    <div className="mt-1">
                      {f.estado === "PAGADO" ? (
                        <Badge tono="verde">Pagado</Badge>
                      ) : f.moroso ? (
                        <Badge tono="rojo">Moroso</Badge>
                      ) : (
                        <Badge tono="amarillo">Pendiente</Badge>
                      )}
                    </div>
                  </div>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
