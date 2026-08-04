"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requireResidente } from "@/lib/residente-session";
import { formatFechaDia, hoyChileUTC } from "@/lib/utils";
import { type FormState, str } from "./types";

const MAX_DIAS_ANTICIPACION = 90;

/** Parsea "YYYY-MM-DD" (input type=date) a medianoche UTC — el formato de las columnas @db.Date. */
function parseFechaDia(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

// ---------------------------------------------------------------------------
// Administrador: espacios comunes
// ---------------------------------------------------------------------------

export async function crearEspacio(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const condominioId = str(formData, "condominioId");
  const nombre = str(formData, "nombre");
  const descripcion = str(formData, "descripcion") || null;

  if (!condominioId) return { error: "Falta el edificio." };
  if (!nombre) return { error: "Dale un nombre al espacio (ej: Quincho)." };
  if (nombre.length > 60) return { error: "El nombre es demasiado largo (máx. 60)." };

  const condominio = await prisma.condominio.findFirst({
    where: { id: condominioId, userId: user.id },
    select: { id: true },
  });
  if (!condominio) return { error: "No encontramos el edificio o no tienes permiso." };

  await prisma.espacioComun.create({ data: { condominioId, nombre, descripcion } });
  revalidatePath(`/edificios/${condominioId}/espacios`);
  return { ok: true };
}

/** Elimina un espacio común (y sus reservas, en cascada). */
export async function eliminarEspacio(formData: FormData): Promise<void> {
  const user = await requireUser();
  const espacioId = str(formData, "espacioId");
  if (!espacioId) return;

  const espacio = await prisma.espacioComun.findFirst({
    where: { id: espacioId, condominio: { userId: user.id } },
    select: { id: true, condominioId: true },
  });
  if (!espacio) return;

  await prisma.espacioComun.delete({ where: { id: espacioId } });
  revalidatePath(`/edificios/${espacio.condominioId}/espacios`);
}

/**
 * Aprueba o rechaza una reserva. Al aprobar se re-verifica dentro de una transacción que
 * no exista OTRA reserva APROBADA para el mismo espacio y fecha (dos pendientes pueden
 * competir por el mismo día; solo una puede ganar).
 */
export async function resolverReserva(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const reservaId = str(formData, "reservaId");
  const decision = str(formData, "decision"); // "APROBADA" | "RECHAZADA"
  const respuesta = str(formData, "respuesta") || null;

  if (!reservaId) return { error: "Falta la reserva." };
  if (decision !== "APROBADA" && decision !== "RECHAZADA") return { error: "Decisión inválida." };

  const reserva = await prisma.reserva.findFirst({
    where: { id: reservaId, espacio: { condominio: { userId: user.id } } },
    select: { id: true, fecha: true, espacioId: true, espacio: { select: { condominioId: true } } },
  });
  if (!reserva) return { error: "No encontramos la reserva o no tienes permiso." };

  try {
    if (decision === "APROBADA") {
      // Serializable: si dos aprobaciones del mismo espacio+fecha corren a la vez, Postgres
      // aborta una en vez de dejar pasar ambas (con Read Committed las dos verían "sin
      // conflicto" y quedaría el día doblemente reservado).
      const resultado = await prisma.$transaction(
        async (tx) => {
          const conflicto = await tx.reserva.findFirst({
            where: {
              espacioId: reserva.espacioId,
              fecha: reserva.fecha,
              estado: "APROBADA",
              id: { not: reservaId },
            },
            select: { id: true },
          });
          if (conflicto) return "conflicto" as const;
          await tx.reserva.update({ where: { id: reservaId }, data: { estado: "APROBADA", respuesta } });
          return "ok" as const;
        },
        { isolationLevel: "Serializable" }
      );
      if (resultado === "conflicto") {
        return { error: `Ya hay otra reserva aprobada para ese espacio el ${formatFechaDia(reserva.fecha)}.` };
      }
    } else {
      await prisma.reserva.update({ where: { id: reservaId }, data: { estado: "RECHAZADA", respuesta } });
    }
  } catch (e) {
    const code = typeof e === "object" && e !== null && "code" in e ? (e as { code: string }).code : null;
    // P2025: la reserva ya no existe (el residente la canceló mientras tanto).
    if (code === "P2025") return { error: "Esa reserva ya no existe — el residente la canceló." };
    // P2034: conflicto de serialización (otra aprobación simultánea ganó).
    if (code === "P2034") return { error: "Otra operación sobre esta reserva se ejecutó al mismo tiempo. Revisa el estado e intenta de nuevo." };
    throw e;
  }

  revalidatePath(`/edificios/${reserva.espacio.condominioId}/espacios`);
  revalidatePath("/portal/reservas");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Residente: pedir y cancelar reservas
// ---------------------------------------------------------------------------

export async function solicitarReserva(_prev: FormState, formData: FormData): Promise<FormState> {
  const residente = await requireResidente();
  const espacioId = str(formData, "espacioId");
  const fechaStr = str(formData, "fecha");
  const nota = str(formData, "nota") || null;

  if (!espacioId) return { error: "Elige el espacio que quieres reservar." };
  const fecha = parseFechaDia(fechaStr);
  if (!fecha) return { error: "Elige una fecha válida." };

  const hoy = hoyChileUTC();
  if (fecha < hoy) return { error: "La fecha ya pasó — elige un día de hoy en adelante." };
  const limite = new Date(hoy.getTime() + MAX_DIAS_ANTICIPACION * 24 * 60 * 60 * 1000);
  if (fecha > limite) return { error: `Se puede reservar con máximo ${MAX_DIAS_ANTICIPACION} días de anticipación.` };
  if (nota && nota.length > 300) return { error: "La nota es demasiado larga (máx. 300)." };

  // El espacio debe ser del MISMO condominio del residente (anti-IDOR).
  const espacio = await prisma.espacioComun.findFirst({
    where: { id: espacioId, condominioId: residente.unidad.condominio.id },
    select: { id: true, nombre: true },
  });
  if (!espacio) return { error: "Ese espacio no existe en tu edificio." };

  const ocupada = await prisma.reserva.findFirst({
    where: { espacioId, fecha, estado: "APROBADA" },
    select: { id: true },
  });
  if (ocupada) return { error: `${espacio.nombre} ya está reservado ese día. Prueba con otra fecha.` };

  const duplicada = await prisma.reserva.findFirst({
    where: { espacioId, fecha, unidadId: residente.unidad.id, estado: "PENDIENTE" },
    select: { id: true },
  });
  if (duplicada) return { error: "Ya tienes una solicitud pendiente para ese espacio y fecha." };

  await prisma.reserva.create({
    data: { espacioId, fecha, nota, unidadId: residente.unidad.id },
  });

  revalidatePath("/portal/reservas");
  return { ok: true };
}

/** El residente cancela una reserva propia que siga PENDIENTE. */
export async function cancelarReservaResidente(formData: FormData): Promise<void> {
  const residente = await requireResidente();
  const reservaId = str(formData, "reservaId");
  if (!reservaId) return;

  await prisma.reserva.deleteMany({
    where: { id: reservaId, unidadId: residente.unidad.id, estado: "PENDIENTE" },
  });
  revalidatePath("/portal/reservas");
}
