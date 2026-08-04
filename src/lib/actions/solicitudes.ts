"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requireResidente } from "@/lib/residente-session";
import { type FormState, str } from "./types";

const MAX_TITULO = 120;
const MAX_TEXTO = 4000;

/** El residente crea una solicitud/reclamo para SU unidad (la de su sesión, nunca un input). */
export async function crearSolicitudResidente(_prev: FormState, formData: FormData): Promise<FormState> {
  const residente = await requireResidente();
  const titulo = str(formData, "titulo");
  const detalle = str(formData, "detalle");

  if (!titulo) return { error: "Ponle un título breve (ej: Luz del pasillo quemada)." };
  if (titulo.length > MAX_TITULO) return { error: `El título es demasiado largo (máx. ${MAX_TITULO}).` };
  if (!detalle) return { error: "Cuéntanos el detalle del problema o pedido." };
  if (detalle.length > MAX_TEXTO) return { error: `El detalle es demasiado largo (máx. ${MAX_TEXTO} caracteres).` };

  await prisma.solicitud.create({
    data: { titulo, detalle, unidadId: residente.unidad.id },
  });

  revalidatePath("/portal/solicitudes");
  return { ok: true };
}

const ESTADOS_VALIDOS = new Set(["ABIERTA", "EN_PROCESO", "RESUELTA"]);

/** El administrador cambia el estado de una solicitud y/o deja una respuesta. */
export async function actualizarSolicitudAdmin(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const solicitudId = str(formData, "solicitudId");
  const estado = str(formData, "estado");
  const respuesta = str(formData, "respuesta") || null;

  if (!solicitudId) return { error: "Falta la solicitud." };
  if (!ESTADOS_VALIDOS.has(estado)) return { error: "Estado inválido." };
  if (respuesta && respuesta.length > MAX_TEXTO) return { error: "La respuesta es demasiado larga." };

  // Propiedad vía relación unidad → condominio → userId (anti-IDOR).
  const solicitud = await prisma.solicitud.findFirst({
    where: { id: solicitudId, unidad: { condominio: { userId: user.id } } },
    select: { id: true, unidad: { select: { condominioId: true } } },
  });
  if (!solicitud) return { error: "No encontramos la solicitud o no tienes permiso." };

  await prisma.solicitud.update({
    where: { id: solicitudId },
    data: { estado: estado as "ABIERTA" | "EN_PROCESO" | "RESUELTA", respuesta },
  });

  revalidatePath(`/edificios/${solicitud.unidad.condominioId}/solicitudes`);
  revalidatePath("/portal/solicitudes");
  return { ok: true };
}
