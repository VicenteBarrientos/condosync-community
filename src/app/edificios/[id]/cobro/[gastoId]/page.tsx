import { redirect, notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser, getSession } from "@/lib/session";
import { getGastoComunDetalle } from "@/lib/data";
import { nombreMes } from "@/lib/utils";

type Params = { id: string; gastoId: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { gastoId } = await params;
  const session = await getSession();
  if (!session?.user?.id) return { title: "CondoSync" };
  const g = await getGastoComunDetalle(gastoId, session.user.id);
  return { title: g ? `${nombreMes(g.mes)} ${g.anio} — ${g.condominio.nombre}` : "CondoSync" };
}

/**
 * La ficha del cobro ya vive en la página del edificio (`?gasto=`).
 * Mantenemos esta ruta para enlaces antiguos y redirigimos allí.
 */
export default async function CobroDetallePage({ params }: { params: Promise<Params> }) {
  const { id, gastoId } = await params;
  const user = await requireUser();
  const gasto = await getGastoComunDetalle(gastoId, user.id);
  if (!gasto || gasto.condominioId !== id) notFound();

  redirect(`/edificios/${id}?gasto=${gastoId}#gastos`);
}
