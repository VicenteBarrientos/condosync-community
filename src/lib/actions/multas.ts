"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { type FormState, str, intOrNull } from "./types";

/** Crea una multa contra una unidad. Queda PENDIENTE y se cargará en el próximo gasto común. */
export async function crearMulta(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const unidadId = str(formData, "unidadId");
  const motivo = str(formData, "motivo");
  const monto = intOrNull(formData, "monto");

  if (!unidadId) return { error: "Elige la unidad multada." };
  if (!motivo) return { error: "Describe el motivo (ej: Ruidos molestos reiterados)." };
  if (motivo.length > 200) return { error: "El motivo es demasiado largo (máx. 200)." };
  if (monto === null || monto <= 0 || monto > 100_000_000) {
    return { error: "Ingresa un monto en pesos mayor a $0." };
  }

  // La unidad debe pertenecer a un condominio del usuario (anti-IDOR).
  const unidad = await prisma.unidad.findFirst({
    where: { id: unidadId, condominio: { userId: user.id } },
    select: { id: true, condominioId: true },
  });
  if (!unidad) return { error: "No encontramos la unidad o no tienes permiso." };

  await prisma.multa.create({ data: { unidadId, motivo, monto } });

  revalidatePath(`/edificios/${unidad.condominioId}/multas`);
  return { ok: true };
}

/** Anula una multa PENDIENTE (las ya cobradas no se anulan: viven dentro de un cobro emitido). */
export async function anularMulta(formData: FormData): Promise<void> {
  const user = await requireUser();
  const multaId = str(formData, "multaId");
  if (!multaId) return;

  const multa = await prisma.multa.findFirst({
    where: { id: multaId, unidad: { condominio: { userId: user.id } } },
    select: { id: true, estado: true, unidad: { select: { condominioId: true } } },
  });
  if (!multa || multa.estado !== "PENDIENTE") return;

  await prisma.multa.update({ where: { id: multaId }, data: { estado: "ANULADA" } });
  revalidatePath(`/edificios/${multa.unidad.condominioId}/multas`);
}
