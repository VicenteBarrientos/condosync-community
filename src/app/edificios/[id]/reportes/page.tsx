import { redirect } from "next/navigation";

/**
 * Reportes se absorbió en el dashboard interactivo de `edificios/[id]`.
 * Mantenemos la ruta para no romper bookmarks / menús viejos.
 */
export default async function ReportesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/edificios/${id}`);
}
