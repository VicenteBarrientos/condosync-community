import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { getComunicadoDetalle } from "@/lib/data";
import { emailConfigurado } from "@/lib/email";
import { construirMensajeComunicado, linkWhatsAppComunicado } from "@/lib/comunicados";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { EnviarComunicado, type DestinatarioComunicado } from "@/components/comunicados/enviar-comunicado";
import { EliminarComunicadoButton } from "@/components/comunicados/eliminar-comunicado-button";
import { formatFecha } from "@/lib/utils";

type Params = { id: string; comunicadoId: string };

export const metadata: Metadata = { title: "Comunicado — CondoSync" };

export default async function ComunicadoDetallePage({ params }: { params: Promise<Params> }) {
  const { id, comunicadoId } = await params;
  const user = await requireUser();
  const comunicado = await getComunicadoDetalle(comunicadoId, user.id);
  if (!comunicado || comunicado.condominio.id !== id) notFound();

  const unidadesDestino = comunicado.paraTodos
    ? comunicado.condominio.unidades
    : comunicado.unidades.map((cu) => cu.unidad);

  const destinatarios: DestinatarioComunicado[] = unidadesDestino
    .filter((u) => u.residente)
    .map((u) => {
      const mensaje = construirMensajeComunicado({
        residenteNombre: u.residente!.nombre,
        condominioNombre: comunicado.condominio.nombre,
        titulo: comunicado.titulo,
        mensaje: comunicado.mensaje,
      });
      return {
        unidadId: u.id,
        numero: u.numero,
        nombre: u.residente!.nombre,
        waLink: linkWhatsAppComunicado(u.residente!.telefono, mensaje),
        tieneEmail: Boolean(u.residente!.email),
      };
    });

  return (
    <>
      <PageHeader
        title={comunicado.titulo}
        subtitle={`${comunicado.condominio.nombre} · ${formatFecha(comunicado.createdAt)}`}
        backHref={`/edificios/${id}/comunicados`}
        backLabel="Comunicados"
      />

      <Card className="mb-6">
        <CardBody>
          <p className="whitespace-pre-wrap text-sm text-gray-700">{comunicado.mensaje}</p>
          <p className="mt-3 text-xs text-gray-400">
            {comunicado.paraTodos ? "Enviado a todos los vecinos" : `Enviado a ${destinatarios.length} unidad(es) seleccionada(s)`}
          </p>
        </CardBody>
      </Card>

      <EnviarComunicado
        comunicadoId={comunicado.id}
        destinatarios={destinatarios}
        emailHabilitado={emailConfigurado()}
        esDemo={user.esDemo || comunicado.condominio.esDemo}
      />

      <div className="mt-8 border-t border-gray-200 pt-6">
        <EliminarComunicadoButton comunicadoId={comunicado.id} />
      </div>
    </>
  );
}
