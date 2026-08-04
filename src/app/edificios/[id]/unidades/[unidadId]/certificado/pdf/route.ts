import { getCurrentUser } from "@/lib/session";
import { getUnidadEstadoCuenta } from "@/lib/data";
import { generarCertificadoPdf } from "@/lib/pdf-certificado";
import { deudaVigente, esMoroso, nombreMes } from "@/lib/utils";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; unidadId: string }> }) {
  const { id, unidadId } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado.", { status: 401 });

  const unidad = await getUnidadEstadoCuenta(unidadId, user.id);
  if (!unidad || unidad.condominio.id !== id) {
    return new Response("No encontramos la unidad o no tienes permiso.", { status: 404 });
  }

  const ahora = new Date();
  const deuda = deudaVigente(unidad.cobros);
  const alDia = deuda === 0;
  const ultimo = unidad.cobros[0] ?? null;
  const hayMoroso = !alDia && ultimo != null && esMoroso(ultimo.estado, ultimo.gastoComun.fechaVencimiento, ahora);
  const desglose = !alDia && ultimo
    ? [
        { concepto: `Gasto común ${nombreMes(ultimo.gastoComun.mes)} ${ultimo.gastoComun.anio}`, monto: ultimo.montoCuota },
        { concepto: "Fondo de reserva", monto: ultimo.montoFondo },
        { concepto: "Saldo de meses anteriores", monto: ultimo.saldoAnterior },
        { concepto: "Interés por mora", monto: ultimo.interes },
        { concepto: "Multas", monto: ultimo.montoMultas },
      ].filter((f) => f.monto > 0)
    : [];

  const pdfBytes = await generarCertificadoPdf({
    condominioNombre: unidad.condominio.nombre,
    unidadNumero: unidad.numero,
    residenteNombre: unidad.residente?.nombre ?? null,
    alDia,
    deuda,
    hayMoroso,
    desglose,
    fechaVencimiento: ultimo?.gastoComun.fechaVencimiento ?? null,
    emitidoPor: user.name ?? "la administración",
  });

  const nombreArchivo = `certificado-unidad-${unidad.numero}.pdf`;
  return new Response(new Uint8Array(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
    },
  });
}
