import Image from "next/image";
import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { getUnidadEstadoCuenta } from "@/lib/data";
import { buttonVariants } from "@/components/ui/button";
import { formatCLP, formatFecha, nombreMes, esMoroso, deudaVigente } from "@/lib/utils";

type Params = { id: string; unidadId: string };

export const metadata: Metadata = { title: "Certificado — CondoSync" };

/**
 * Certificado de estado de gastos comunes de una unidad, listo para imprimir o guardar
 * como PDF (Ctrl+P → Guardar como PDF). Si la unidad está al día certifica eso; si tiene
 * deuda, emite un "estado de deuda" con el detalle — ambos documentos se usan en Chile
 * para ventas/arriendos de propiedades.
 */
export default async function CertificadoPage({ params }: { params: Promise<Params> }) {
  const { id, unidadId } = await params;
  const user = await requireUser();
  const unidad = await getUnidadEstadoCuenta(unidadId, user.id);
  if (!unidad || unidad.condominio.id !== id) notFound();

  const ahora = new Date();
  // Deuda vigente = monto del ÚLTIMO cobro si está pendiente (ya arrastra saldos e intereses
  // de meses anteriores). Sumar todos los cobros pendientes duplicaría la deuda arrastrada.
  const deuda = deudaVigente(unidad.cobros);
  const alDia = deuda === 0;
  const ultimo = unidad.cobros[0] ?? null; // vienen ordenados por año/mes desc
  const hayMoroso =
    !alDia && ultimo != null && esMoroso(ultimo.estado, ultimo.gastoComun.fechaVencimiento, ahora);
  const desglose = !alDia && ultimo
    ? [
        { concepto: `Gasto común ${nombreMes(ultimo.gastoComun.mes)} ${ultimo.gastoComun.anio}`, monto: ultimo.montoCuota },
        { concepto: "Fondo de reserva", monto: ultimo.montoFondo },
        { concepto: "Saldo de meses anteriores", monto: ultimo.saldoAnterior },
        { concepto: "Interés por mora", monto: ultimo.interes },
        { concepto: "Multas", monto: ultimo.montoMultas },
      ].filter((f) => f.monto > 0)
    : [];

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <Link href={`/edificios/${id}/unidades/${unidadId}`} className="text-sm text-gray-400 hover:text-gray-600">
          ← Volver al historial
        </Link>
        <a href={`/edificios/${id}/unidades/${unidadId}/certificado/pdf`} className={buttonVariants({ size: "sm" })}>
          ⬇ Descargar PDF
        </a>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-10 print:border-0 print:p-0">
        <div className="mb-8 flex items-center justify-between border-b border-gray-200 pb-6">
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              {alDia ? "Certificado de gastos comunes al día" : "Estado de deuda de gastos comunes"}
            </h1>
            <p className="mt-1 text-sm text-gray-500">{unidad.condominio.nombre}</p>
          </div>
          <Image src="/logo.svg" alt="CondoSync" className="h-10 w-10" width={40} height={40} />
        </div>

        <p className="text-sm leading-relaxed text-gray-700">
          La administración de <span className="font-semibold">{unidad.condominio.nombre}</span> certifica que la
          unidad <span className="font-semibold">{unidad.numero}</span>
          {unidad.residente ? (
            <>
              , cuyo residente registrado es <span className="font-semibold">{unidad.residente.nombre}</span>,
            </>
          ) : (
            ","
          )}{" "}
          {alDia ? (
            <>
              se encuentra <span className="font-semibold text-green-700">al día</span> en el pago de sus gastos
              comunes a la fecha de emisión de este certificado.
            </>
          ) : (
            <>
              registra a la fecha una deuda de gastos comunes por un total de{" "}
              <span className="font-semibold text-red-700">{formatCLP(deuda)}</span>
              {hayMoroso ? ", que incluye montos vencidos" : ""}, según el siguiente detalle:
            </>
          )}
        </p>

        {!alDia && ultimo && (
          <>
            <table className="mt-6 w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-400">
                  <th className="pb-2">Concepto</th>
                  <th className="pb-2 text-right">Monto</th>
                </tr>
              </thead>
              <tbody>
                {desglose.map((f) => (
                  <tr key={f.concepto} className="border-b border-gray-100">
                    <td className="py-2 text-gray-700">{f.concepto}</td>
                    <td className="py-2 text-right font-medium text-gray-900">{formatCLP(f.monto)}</td>
                  </tr>
                ))}
                <tr>
                  <td className="py-2 font-semibold text-gray-900">Total</td>
                  <td className="py-2 text-right font-bold text-gray-900">{formatCLP(deuda)}</td>
                </tr>
              </tbody>
            </table>
            {ultimo.gastoComun.fechaVencimiento && (
              <p className="mt-2 text-xs text-gray-400">
                Vencimiento del período: {formatFecha(ultimo.gastoComun.fechaVencimiento)}.
              </p>
            )}
          </>
        )}

        <div className="mt-10 space-y-1 text-xs text-gray-400">
          <p>Emitido el {formatFecha(ahora)} por {user.name ?? "la administración"} vía CondoSync.</p>
          <p>
            Este documento refleja los registros de la administración a la fecha de emisión y no reemplaza
            certificados que requieran firma notarial.
          </p>
        </div>

        <div className="mt-12 print:mt-20">
          <div className="mx-auto w-64 border-t border-gray-300 pt-2 text-center text-xs text-gray-400">
            Firma administración
          </div>
        </div>
      </div>
    </div>
  );
}
