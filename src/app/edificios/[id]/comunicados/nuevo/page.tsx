import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { getCondominioParaComunicado } from "@/lib/data";
import { PageHeader } from "@/components/ui/page-header";
import { NuevoComunicadoForm } from "@/components/comunicados/nuevo-comunicado-form";

export const metadata: Metadata = { title: "Nuevo comunicado — CondoSync" };

export default async function NuevoComunicadoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const condominio = await getCondominioParaComunicado(id, user.id);
  if (!condominio) notFound();

  return (
    <>
      <PageHeader
        title="Nuevo comunicado"
        subtitle={condominio.nombre}
        backHref={`/edificios/${id}/comunicados`}
        backLabel="Comunicados"
      />

      <NuevoComunicadoForm
        condominioId={id}
        unidades={condominio.unidades.map((u) => ({
          id: u.id,
          numero: u.numero,
          piso: u.piso,
          residenteNombre: u.residente?.nombre ?? null,
        }))}
      />
    </>
  );
}
