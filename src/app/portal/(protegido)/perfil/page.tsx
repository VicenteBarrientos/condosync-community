import type { Metadata } from "next";
import { requireResidente } from "@/lib/residente-session";
import { PageHeader } from "@/components/ui/page-header";
import { PerfilResidenteForm } from "@/components/portal/perfil-residente-form";

export const metadata: Metadata = { title: "Mi perfil — CondoSync" };

export default async function PerfilResidentePage() {
  const residente = await requireResidente();

  return (
    <>
      <PageHeader
        title="Mi perfil"
        subtitle={`Unidad ${residente.unidad.numero} · ${residente.unidad.condominio.nombre}`}
        backHref="/portal"
        backLabel="Volver"
      />
      <PerfilResidenteForm nombre={residente.nombre} telefono={residente.telefono ?? ""} email={residente.email} />
    </>
  );
}
