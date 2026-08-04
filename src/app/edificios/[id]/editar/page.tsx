import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getCondominioDetalle } from "@/lib/data";
import { PageHeader } from "@/components/ui/page-header";
import { EditarEdificioForm } from "@/components/forms/editar-edificio-form";

export default async function EditarEdificioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const condominio = await getCondominioDetalle(id, user.id);
  if (!condominio) notFound();

  return (
    <>
      <PageHeader title="Editar edificio" backHref={`/edificios/${id}`} backLabel={condominio.nombre} />
      <div className="mx-auto max-w-2xl">
        <EditarEdificioForm
          edificio={{
            id: condominio.id,
            nombre: condominio.nombre,
            direccion: condominio.direccion,
            comuna: condominio.comuna,
            region: condominio.region,
            banco: condominio.banco,
            tipoCuenta: condominio.tipoCuenta,
            numeroCuenta: condominio.numeroCuenta,
            nombreTitular: condominio.nombreTitular,
            rutTitular: condominio.rutTitular,
          }}
        />
      </div>
    </>
  );
}
