"use server";

import { revalidatePath } from "next/cache";
import { cargarCobroParaColilla, cargarColillasGastoComun } from "@/lib/colilla-datos";
import { asuntoColilla, construirMensajeColilla } from "@/lib/colilla-mensajes";
import { nombreArchivoColillaIndividual } from "@/lib/colilla-export-response";
import { subirColillaPdf } from "@/lib/colilla-storage";

import { generarColillaPdf } from "@/lib/pdf-colilla";
import { requireUser } from "@/lib/session";
import { enviarEmail, emailConfigurado } from "@/lib/email";
import { construirEmailCobroHtml } from "@/lib/email-cobro-template";
import { linkWhatsApp } from "@/lib/avisos";
import { prisma } from "@/lib/prisma";

function revalidarGasto(condominioId: string, gastoId: string) {
  revalidatePath(`/edificios/${condominioId}/cobro/${gastoId}`);
}

export async function previsualizarEnvioColillaEmail(cobroId: string): Promise<
  { ok: true; to: string; subject: string; text: string; html: string } | { ok: false; error: string }
> {
  const user = await requireUser();
  const cobro = await cargarCobroParaColilla(cobroId, user.id);
  if (!cobro) return { ok: false, error: "No encontramos el cobro o no tienes permiso." };
  if (cobro.gastoComun.condominio.esDemo) {
    return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  }

  const residente = cobro.unidad.residente;
  if (!residente?.email) return { ok: false, error: "Este residente no tiene email registrado." };

  const datos = {
    residenteNombre: residente.nombre,
    condominioNombre: cobro.gastoComun.condominio.nombre,
    unidadNumero: cobro.unidad.numero,
    mes: cobro.gastoComun.mes,
    anio: cobro.gastoComun.anio,
    monto: cobro.monto,
    fechaVencimiento: cobro.gastoComun.fechaVencimiento,
  };

  const text = construirMensajeColilla(datos);
  const html = construirEmailCobroHtml({
    tipo: "EMISION",
    ...datos,
    portalUrl: `${(process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "")}/portal/login`,
    mensaje: "Adjuntamos la colilla con el detalle completo de este gasto común. También puedes revisarlo desde el portal de residentes.",
  });

  return {
    ok: true,
    to: residente.email,
    subject: asuntoColilla(datos),
    text,
    html,
  };
}

export async function enviarColillaPorEmail(
  cobroId: string,
  overrides?: { subject?: string; text?: string }
): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (user.esDemo) return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  const cobro = await cargarCobroParaColilla(cobroId, user.id);
  if (!cobro) return { ok: false, error: "No encontramos el cobro o no tienes permiso." };
  if (cobro.gastoComun.condominio.esDemo) {
    return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  }

  const residente = cobro.unidad.residente;
  if (!residente?.email) return { ok: false, error: "Este residente no tiene email registrado." };
  if (!emailConfigurado()) {
    return { ok: false, error: "El envío por email no está configurado (falta RESEND_API_KEY)." };
  }

  const colillas = await cargarColillasGastoComun(cobro.gastoComunId, cobro.gastoComun.condominioId, user.id, {
    unidadId: cobro.unidadId,
  });
  if (!colillas?.[0]) return { ok: false, error: "No pudimos generar la colilla." };
  const colilla = colillas[0];
  const pdfBytes = await generarColillaPdf(colilla);
  const nombrePdf = nombreArchivoColillaIndividual(colilla.gasto.mes, colilla.gasto.anio, colilla.unidad.numero);

  const datos = {
    residenteNombre: residente.nombre,
    condominioNombre: cobro.gastoComun.condominio.nombre,
    unidadNumero: cobro.unidad.numero,
    mes: cobro.gastoComun.mes,
    anio: cobro.gastoComun.anio,
    monto: cobro.monto,
    fechaVencimiento: cobro.gastoComun.fechaVencimiento,
  };

  const subject = overrides?.subject?.trim() || asuntoColilla(datos);
  const mensaje = overrides?.text?.trim() || construirMensajeColilla(datos);
  const mensajeHtml = overrides?.text?.trim() || "Adjuntamos la colilla con el detalle completo de este gasto común. También puedes revisarlo desde el portal de residentes.";
  const html = construirEmailCobroHtml({
    tipo: "EMISION",
    ...datos,
    portalUrl: `${(process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "")}/portal/login`,
    mensaje: mensajeHtml,
  });
  const resultado = await enviarEmail({
    to: residente.email,
    subject,
    text: mensaje,
    html,
    attachments: [{ filename: nombrePdf, content: Buffer.from(pdfBytes) }],
  });

  await prisma.aviso.create({
    data: {
      cobroId,
      canal: "EMAIL",
      estado: resultado.ok ? "ENVIADO" : "FALLIDO",
      mensaje,
      error: resultado.ok ? null : resultado.error ?? "Error desconocido",
    },
  });

  revalidarGasto(cobro.gastoComun.condominioId, cobro.gastoComunId);
  return resultado.ok ? { ok: true } : { ok: false, error: resultado.error };
}

export async function prepararColillaWhatsApp(cobroId: string): Promise<
  { ok: true; waLink: string; mensaje: string } | { ok: false; error: string }
> {
  const user = await requireUser();
  if (user.esDemo) return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  const cobro = await cargarCobroParaColilla(cobroId, user.id);
  if (!cobro) return { ok: false, error: "No encontramos el cobro o no tienes permiso." };
  if (cobro.gastoComun.condominio.esDemo) {
    return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  }

  const residente = cobro.unidad.residente;
  if (!residente?.telefono) return { ok: false, error: "Este residente no tiene teléfono registrado." };

  const colillas = await cargarColillasGastoComun(cobro.gastoComunId, cobro.gastoComun.condominioId, user.id, {
    unidadId: cobro.unidadId,
  });
  if (!colillas?.[0]) return { ok: false, error: "No pudimos generar la colilla." };

  const { url: colillaUrl } = await subirColillaPdf(colillas[0], {
    cobroId: cobro.id,
    gastoId: cobro.gastoComunId,
    unidadId: cobro.unidadId,
    condominioId: cobro.gastoComun.condominioId,
  });

  const mensaje = construirMensajeColilla({
    residenteNombre: residente.nombre,
    condominioNombre: cobro.gastoComun.condominio.nombre,
    unidadNumero: cobro.unidad.numero,
    mes: cobro.gastoComun.mes,
    anio: cobro.gastoComun.anio,
    monto: cobro.monto,
    fechaVencimiento: cobro.gastoComun.fechaVencimiento,
    colillaUrl,
  });

  const waLink = linkWhatsApp(residente.telefono, mensaje);
  if (!waLink) return { ok: false, error: "El teléfono del residente no es válido para WhatsApp." };

  return { ok: true, waLink, mensaje };
}

/** Registra el envío de colilla por WhatsApp (el chat se abre en el cliente). */
export async function registrarColillaWhatsApp(cobroId: string, mensaje: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (user.esDemo) return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  const cobro = await cargarCobroParaColilla(cobroId, user.id);
  if (!cobro) return { ok: false, error: "No encontramos el cobro o no tienes permiso." };
  if (cobro.gastoComun.condominio.esDemo) {
    return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  }

  await prisma.aviso.create({
    data: { cobroId, canal: "WHATSAPP", estado: "ENVIADO", mensaje },
  });

  revalidarGasto(cobro.gastoComun.condominioId, cobro.gastoComunId);
  return { ok: true };
}
