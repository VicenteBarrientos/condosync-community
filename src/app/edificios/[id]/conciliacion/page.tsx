import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getCondominioDetalle } from "@/lib/data";
import { withRetry } from "@/lib/retry";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui/page-header";
import { TablaConciliacion } from "@/components/conciliacion/tabla-conciliacion";
import { obtenerPropuestasConciliacion } from "@/lib/actions/conciliacion";

interface ConciliacionPageProps {
  params: Promise<{ id: string }>;
}

export default async function ConciliacionPage({ params }: ConciliacionPageProps) {
  const { id } = await params;
  const user = await requireUser();

  // Validar propiedad del condominio
  const condominio = await getCondominioDetalle(id, user.id);
  if (!condominio) notFound();

  // Obtener propuestas de conciliación automática (llamando al microservicio LedgerMail)
  const resPropuestas = await obtenerPropuestasConciliacion(id);

  const propuestasIniciales = resPropuestas.propuestas || [];
  const errorServicio = resPropuestas.error || null;

  // Obtener la lista completa de deudas/cobros pendientes para asignaciones manuales de este edificio
  const cobrosDb = await withRetry(() =>
    prisma.cobro.findMany({
      where: {
        gastoComun: { condominioId: id },
        estado: "PENDIENTE",
      },
      include: {
        unidad: {
          include: { residente: true },
        },
      },
      orderBy: {
        unidad: { numero: "asc" },
      },
    })
  );

  const todosCobrosPendientes = cobrosDb.map((c) => ({
    id: c.id,
    monto: c.monto,
    unidadNumero: c.unidad.numero,
    residenteNombre: c.unidad.residente?.nombre || "Sin Residente",
  }));

  return (
    <>
      <PageHeader
        title="Conciliación Bancaria"
        subtitle={`Asocia transferencias bancarias de Banco de Chile a cobros pendientes del condominio: ${condominio.nombre}`}
        backHref={`/edificios/${id}`}
        backLabel="Volver al edificio"
      />

      <div className="space-y-6">
        {errorServicio && (
          <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 p-4 rounded-lg text-sm">
            <strong>Aviso de conexión:</strong> No se pudo conectar automáticamente con el servidor de LedgerMail ({errorServicio}). Asegúrate de que el servicio esté levantado en el puerto asignado.
          </div>
        )}

        <TablaConciliacion
          propuestasIniciales={propuestasIniciales}
          todosCobrosPendientes={todosCobrosPendientes}
        />
      </div>
    </>
  );
}
