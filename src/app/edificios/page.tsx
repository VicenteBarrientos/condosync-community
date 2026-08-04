import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getCondominiosDeUsuario } from "@/lib/data";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * Entrada del área autenticada. Si hay edificios, va directo al dashboard del
 * más reciente (el selector de edificio vive en la ficha). Si no hay ninguno,
 * muestra el empty state para crear el primero.
 */
export default async function EdificiosPage() {
  const user = await requireUser();
  const condominios = await getCondominiosDeUsuario(user.id);

  if (condominios.length > 0) {
    redirect(`/edificios/${condominios[0].id}`);
  }

  return (
    <>
      <PageHeader title="CondoSync" subtitle="Aún no tienes edificios registrados" />

      <EmptyState
        icon="🏢"
        title="Agrega tu primer edificio"
        description="Registra los datos del condominio y sus unidades para empezar a gestionar los gastos comunes."
        action={
          <Link href="/edificios/nuevo" className={buttonVariants()}>
            + Crear edificio
          </Link>
        }
      />
    </>
  );
}
