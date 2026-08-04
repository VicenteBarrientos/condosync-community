"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { construirMensajeComunicado, asuntoComunicado } from "@/lib/comunicados";
import { enviarEmail } from "@/lib/email";
import { type FormState, str } from "./types";

const MAX_TITULO = 120;
const MAX_MENSAJE = 4000;

/** Crea un comunicado (para todas las unidades, o solo las seleccionadas) y redirige a su detalle. */
export async function crearComunicado(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const condominioId = str(formData, "condominioId");
  const titulo = str(formData, "titulo");
  const mensaje = str(formData, "mensaje");
  const modo = str(formData, "modo"); // "todos" | "seleccion"

  if (!condominioId) return { error: "Falta el edificio." };
  if (!titulo) return { error: "Ponle un título al comunicado." };
  if (titulo.length > MAX_TITULO) return { error: `El título es demasiado largo (máx. ${MAX_TITULO}).` };
  if (!mensaje) return { error: "Escribe el mensaje del comunicado." };
  if (mensaje.length > MAX_MENSAJE) return { error: `El mensaje es demasiado largo (máx. ${MAX_MENSAJE} caracteres).` };

  const condominio = await prisma.condominio.findFirst({
    where: { id: condominioId, userId: user.id },
    select: { id: true, unidades: { select: { id: true } } },
  });
  if (!condominio) return { error: "No encontramos el edificio o no tienes permiso." };

  const paraTodos = modo !== "seleccion";
  let unidadIds: string[] = [];
  if (!paraTodos) {
    const idsEnviados = new Set(formData.getAll("unidadIds").map(String));
    const validos = new Set(condominio.unidades.map((u) => u.id));
    unidadIds = [...idsEnviados].filter((id) => validos.has(id)); // anti-IDOR: solo unidades de ESTE edificio
    if (unidadIds.length === 0) return { error: "Selecciona al menos una unidad." };
  }

  const comunicado = await prisma.comunicado.create({
    data: {
      condominioId,
      titulo,
      mensaje,
      paraTodos,
      unidades: paraTodos ? undefined : { create: unidadIds.map((unidadId) => ({ unidadId })) },
    },
  });

  revalidatePath(`/edificios/${condominioId}/comunicados`);
  redirect(`/edificios/${condominioId}/comunicados/${comunicado.id}`);
}

/** Elimina un comunicado (con chequeo de propiedad). */
export async function eliminarComunicado(formData: FormData): Promise<void> {
  const user = await requireUser();
  const comunicadoId = str(formData, "comunicadoId");
  if (!comunicadoId) return;

  const c = await prisma.comunicado.findFirst({
    where: { id: comunicadoId, condominio: { userId: user.id } },
    select: { id: true, condominioId: true },
  });
  if (!c) return;

  await prisma.comunicado.delete({ where: { id: comunicadoId } });
  revalidatePath(`/edificios/${c.condominioId}/comunicados`);
  redirect(`/edificios/${c.condominioId}/comunicados`);
}

async function cargarComunicadoConDestinatarios(comunicadoId: string, userId: string) {
  const comunicado = await prisma.comunicado.findFirst({
    where: { id: comunicadoId, condominio: { userId } },
    select: {
      titulo: true,
      mensaje: true,
      paraTodos: true,
      condominio: {
        select: {
          nombre: true,
          esDemo: true,
          unidades: { select: { residente: { select: { nombre: true, email: true } } } },
        },
      },
      unidades: { select: { unidad: { select: { residente: { select: { nombre: true, email: true } } } } } },
    },
  });
  if (!comunicado) return null;

  const residentes = (
    comunicado.paraTodos
      ? comunicado.condominio.unidades.map((u) => u.residente)
      : comunicado.unidades.map((cu) => cu.unidad.residente)
  ).filter((r): r is { nombre: string; email: string | null } => Boolean(r));

  return { comunicado, residentes };
}

/**
 * Arma el asunto y texto del comunicado (mismo mensaje para todos) sin enviarlo, para que
 * el administrador lo revise y edite antes de confirmar el envío masivo.
 */
export async function previsualizarComunicadoEmail(comunicadoId: string): Promise<
  { ok: true; subject: string; text: string; destinatarios: number } | { ok: false; error: string }
> {
  const user = await requireUser();
  const cargado = await cargarComunicadoConDestinatarios(comunicadoId, user.id);
  if (!cargado) return { ok: false, error: "No encontramos el comunicado o no tienes permiso." };

  const destinatarios = cargado.residentes.filter((r) => r.email).length;
  const datos = {
    residenteNombre: "vecino/a",
    condominioNombre: cargado.comunicado.condominio.nombre,
    titulo: cargado.comunicado.titulo,
    mensaje: cargado.comunicado.mensaje,
  };
  return {
    ok: true,
    subject: asuntoComunicado(datos),
    text: construirMensajeComunicado(datos),
    destinatarios,
  };
}

/**
 * Envía por email (a todos de una vez) el comunicado a los residentes destinatarios que
 * tengan email. WhatsApp se manda desde el cliente (un clic por chat, wa.me no permite
 * envío automático) — esta acción es solo la parte de email.
 *
 * Si se pasan `overrides` (del preview editado por el administrador), se manda ese asunto/
 * texto exacto y literal a TODOS los destinatarios (ya no se interpola el nombre de cada
 * residente, porque el admin ya vio y aprobó el texto final tal cual).
 */
export async function enviarComunicadoEmailMasivo(
  comunicadoId: string,
  overrides?: { subject?: string; text?: string }
): Promise<{
  ok: boolean;
  enviados: number;
  fallidos: number;
  sinEmail: number;
  error?: string;
}> {
  const user = await requireUser();
  const nada = { enviados: 0, fallidos: 0, sinEmail: 0 };
  if (user.esDemo) {
    return { ok: false, ...nada, error: "Los envíos externos están desactivados en modo demo." };
  }

  const cargado = await cargarComunicadoConDestinatarios(comunicadoId, user.id);
  if (!cargado) return { ok: false, ...nada, error: "No encontramos el comunicado o no tienes permiso." };
  if (cargado.comunicado.condominio.esDemo) {
    return { ok: false, ...nada, error: "Los envíos externos están desactivados en modo demo." };
  }
  const { comunicado, residentes } = cargado;

  const subjectFijo = overrides?.subject?.trim();
  const textoFijo = overrides?.text?.trim();

  let enviados = 0;
  let fallidos = 0;
  let sinEmail = 0;

  for (const r of residentes) {
    if (!r.email) {
      sinEmail += 1;
      continue;
    }
    const datos = {
      residenteNombre: r.nombre,
      condominioNombre: comunicado.condominio.nombre,
      titulo: comunicado.titulo,
      mensaje: comunicado.mensaje,
    };
    const resultado = await enviarEmail({
      to: r.email,
      subject: subjectFijo || asuntoComunicado(datos),
      text: textoFijo || construirMensajeComunicado(datos),
    });
    if (resultado.ok) enviados += 1;
    else fallidos += 1;
  }

  return { ok: true, enviados, fallidos, sinEmail };
}
