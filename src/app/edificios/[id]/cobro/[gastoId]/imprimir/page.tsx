import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { cargarColillasGastoComun, parsearOpcionesExportColilla } from "@/lib/colilla-datos";
import { ColillaImprimible } from "@/components/cobros/colilla-imprimible";
import { ImprimirToolbar } from "@/components/cobros/imprimir-toolbar";
import { nombreMes } from "@/lib/utils";

type Params = { id: string; gastoId: string };

export async function generateMetadata(): Promise<Metadata> {
  return { title: "Imprimir colillas — CondoSync" };
}

export default async function ImprimirColillasPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id, gastoId } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (typeof v === "string") query.set(k, v);
  }

  const embed = sp.embed === "1" || sp.preview === "1";
  const colillas = await cargarColillasGastoComun(gastoId, id, user.id, parsearOpcionesExportColilla(query));
  if (!colillas?.length) notFound();

  const periodo = `${nombreMes(colillas[0].gasto.mes)} ${colillas[0].gasto.anio}`;

  return (
    <>
      {!embed && <ImprimirToolbar periodo={periodo} cantidad={colillas.length} />}
      <ColillaImprimible colillas={colillas} condominioNombre={colillas[0].condominio.nombre} embed={embed} />
    </>
  );
}