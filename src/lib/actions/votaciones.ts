"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requireResidente } from "@/lib/residente-session";
import { votacionCerrada } from "@/lib/votaciones";
import { type FormState, str } from "./types";

const MAX_OPCIONES = 10;

/** El administrador crea una votación con sus opciones. */
export async function crearVotacion(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const condominioId = str(formData, "condominioId");
  const titulo = str(formData, "titulo");
  const descripcion = str(formData, "descripcion") || null;
  const cierreStr = str(formData, "fechaCierre");

  if (!condominioId) return { error: "Falta el edificio." };
  if (!titulo) return { error: "Escribe la pregunta a votar." };
  if (titulo.length > 150) return { error: "La pregunta es demasiado larga (máx. 150)." };
  if (descripcion && descripcion.length > 2000) return { error: "La descripción es demasiado larga." };

  // Opciones: textos no vacíos, sin duplicados, entre 2 y 10.
  const opciones = [...new Set(formData.getAll("opciones").map((o) => String(o).trim()).filter(Boolean))];
  if (opciones.length < 2) return { error: "Agrega al menos 2 opciones distintas." };
  if (opciones.length > MAX_OPCIONES) return { error: `Máximo ${MAX_OPCIONES} opciones.` };
  if (opciones.some((o) => o.length > 100)) return { error: "Cada opción puede tener máximo 100 caracteres." };

  // Igual que el vencimiento de cobros: fin del día en hora local, no medianoche UTC.
  const fechaCierre = cierreStr ? new Date(`${cierreStr}T23:59:59`) : null;
  if (fechaCierre && Number.isNaN(fechaCierre.getTime())) return { error: "La fecha de cierre no es válida." };

  const condominio = await prisma.condominio.findFirst({
    where: { id: condominioId, userId: user.id },
    select: { id: true },
  });
  if (!condominio) return { error: "No encontramos el edificio o no tienes permiso." };

  await prisma.votacion.create({
    data: {
      condominioId,
      titulo,
      descripcion,
      fechaCierre,
      opciones: { create: opciones.map((texto) => ({ texto })) },
    },
  });

  revalidatePath(`/edificios/${condominioId}/votaciones`);
  revalidatePath("/portal/votaciones");
  return { ok: true };
}

/** Cierra una votación (los residentes ya no pueden votar; los resultados quedan visibles). */
export async function cerrarVotacion(formData: FormData): Promise<void> {
  const user = await requireUser();
  const votacionId = str(formData, "votacionId");
  if (!votacionId) return;

  const votacion = await prisma.votacion.findFirst({
    where: { id: votacionId, condominio: { userId: user.id } },
    select: { id: true, condominioId: true },
  });
  if (!votacion) return;

  await prisma.votacion.update({ where: { id: votacionId }, data: { estado: "CERRADA" } });
  revalidatePath(`/edificios/${votacion.condominioId}/votaciones`);
  revalidatePath("/portal/votaciones");
}

/** Elimina una votación y sus votos. */
export async function eliminarVotacion(formData: FormData): Promise<void> {
  const user = await requireUser();
  const votacionId = str(formData, "votacionId");
  if (!votacionId) return;

  const votacion = await prisma.votacion.findFirst({
    where: { id: votacionId, condominio: { userId: user.id } },
    select: { id: true, condominioId: true },
  });
  if (!votacion) return;

  await prisma.votacion.delete({ where: { id: votacionId } });
  revalidatePath(`/edificios/${votacion.condominioId}/votaciones`);
  revalidatePath("/portal/votaciones");
}

/**
 * El residente vota por SU unidad (la de la sesión). Un voto por unidad; se puede
 * cambiar mientras la votación siga abierta (upsert).
 */
export async function votar(_prev: FormState, formData: FormData): Promise<FormState> {
  const residente = await requireResidente();
  const votacionId = str(formData, "votacionId");
  const opcionId = str(formData, "opcionId");

  if (!votacionId) return { error: "Falta la votación." };
  if (!opcionId) return { error: "Elige una opción antes de votar." };

  // La votación debe ser del condominio del residente (anti-IDOR) y estar abierta.
  const votacion = await prisma.votacion.findFirst({
    where: { id: votacionId, condominioId: residente.unidad.condominio.id },
    select: { id: true, estado: true, fechaCierre: true, condominioId: true, opciones: { select: { id: true } } },
  });
  if (!votacion) return { error: "No encontramos la votación." };
  if (votacionCerrada(votacion)) return { error: "Esta votación ya está cerrada." };
  if (!votacion.opciones.some((o) => o.id === opcionId)) return { error: "Esa opción no existe en esta votación." };

  await prisma.voto.upsert({
    where: { votacionId_unidadId: { votacionId, unidadId: residente.unidad.id } },
    create: { votacionId, opcionId, unidadId: residente.unidad.id },
    update: { opcionId },
  });

  revalidatePath("/portal/votaciones");
  revalidatePath(`/edificios/${votacion.condominioId}/votaciones`);
  return { ok: true };
}
