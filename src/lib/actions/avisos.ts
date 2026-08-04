"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { construirMensajeMoroso, asuntoMoroso, type DatosAviso } from "@/lib/avisos";
import { enviarEmail, emailConfigurado } from "@/lib/email";
import { construirEmailCobroHtml } from "@/lib/email-cobro-template";

/** Carga un cobro con todo el contexto para el aviso, validando propiedad vía relación. */
async function cargarCobroParaAviso(cobroId: string, userId: string) {
  return prisma.cobro.findFirst({
    where: { id: cobroId, gastoComun: { condominio: { userId } } },
    include: {
      unidad: { include: { residente: true } },
      gastoComun: { include: { condominio: true } },
    },
  });
}

type CobroConContexto = NonNullable<Awaited<ReturnType<typeof cargarCobroParaAviso>>>;

function aDatosAviso(cobro: CobroConContexto): DatosAviso {
  const { unidad, gastoComun } = cobro;
  const c = gastoComun.condominio;
  return {
    residenteNombre: unidad.residente?.nombre ?? "vecino/a",
    condominioNombre: c.nombre,
    unidadNumero: unidad.numero,
    mes: gastoComun.mes,
    anio: gastoComun.anio,
    monto: cobro.monto,
    montoCuota: cobro.montoCuota,
    montoFondo: cobro.montoFondo,
    saldoAnterior: cobro.saldoAnterior,
    interes: cobro.interes,
    montoMultas: cobro.montoMultas,
    fechaVencimiento: gastoComun.fechaVencimiento,
    banco: c.banco,
    tipoCuenta: c.tipoCuenta,
    numeroCuenta: c.numeroCuenta,
    nombreTitular: c.nombreTitular,
    rutTitular: c.rutTitular,
  };
}

function revalidar(cobro: CobroConContexto) {
  revalidatePath(`/edificios/${cobro.gastoComun.condominioId}/cobro/${cobro.gastoComunId}`);
}

/**
 * Registra que se envió un aviso por WhatsApp. El envío real ocurre en el cliente
 * (link wa.me); acá dejamos constancia del aviso con el texto enviado.
 */
export async function registrarAvisoWhatsApp(cobroId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (user.esDemo) return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  const cobro = await cargarCobroParaAviso(cobroId, user.id);
  if (!cobro) return { ok: false, error: "No encontramos el cobro o no tienes permiso." };
  if (cobro.gastoComun.condominio.esDemo) {
    return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  }
  if (cobro.estado === "PAGADO") return { ok: false, error: "Este cobro ya está pagado." };

  const mensaje = construirMensajeMoroso(aDatosAviso(cobro));
  await prisma.aviso.create({
    data: { cobroId, canal: "WHATSAPP", estado: "ENVIADO", mensaje },
  });

  revalidar(cobro);
  return { ok: true };
}

/**
 * Arma el asunto y texto del aviso de un cobro sin enviarlo, para que el administrador
 * lo revise (y edite si quiere) antes de confirmar el envío.
 */
export async function previsualizarAvisoEmail(cobroId: string): Promise<
  { ok: true; to: string; subject: string; text: string; html: string } | { ok: false; error: string }
> {
  const user = await requireUser();
  const cobro = await cargarCobroParaAviso(cobroId, user.id);
  if (!cobro) return { ok: false, error: "No encontramos el cobro o no tienes permiso." };
  if (cobro.gastoComun.condominio.esDemo) {
    return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  }

  const email = cobro.unidad.residente?.email;
  if (!email) return { ok: false, error: "Este residente no tiene email registrado." };

  const datos = aDatosAviso(cobro);
  const text = construirMensajeMoroso(datos);
  const portalUrl = `${(process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "")}/portal/login`;
  const html = construirEmailCobroHtml({
    tipo: "RECORDATORIO",
    ...datos,
    portalUrl,
    mensaje: "Este es un recordatorio amable de la administración. Puedes revisar el detalle y registrar tu pago desde el portal de residentes.",
  });
  return { ok: true, to: email, subject: asuntoMoroso(datos), text, html };
}

/**
 * Envía el recordatorio por email vía Resend y registra el Aviso (ENVIADO o FALLIDO).
 * Si se pasan `overrides` (del preview editado por el administrador), se envía ese texto
 * exacto en vez del generado automáticamente — y así queda también guardado en el Aviso.
 */
export async function enviarAvisoEmail(
  cobroId: string,
  overrides?: { subject?: string; text?: string }
): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (user.esDemo) return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  const cobro = await cargarCobroParaAviso(cobroId, user.id);
  if (!cobro) return { ok: false, error: "No encontramos el cobro o no tienes permiso." };
  if (cobro.gastoComun.condominio.esDemo) {
    return { ok: false, error: "Los envíos externos están desactivados en modo demo." };
  }
  if (cobro.estado === "PAGADO") return { ok: false, error: "Este cobro ya está pagado." };

  const email = cobro.unidad.residente?.email;
  if (!email) return { ok: false, error: "Este residente no tiene email registrado." };
  if (!emailConfigurado()) {
    return { ok: false, error: "El envío por email no está configurado (falta RESEND_API_KEY)." };
  }

  const datos = aDatosAviso(cobro);
  const subject = overrides?.subject?.trim() || asuntoMoroso(datos);
  const mensaje = overrides?.text?.trim() || construirMensajeMoroso(datos);
  const portalUrl = `${(process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "")}/portal/login`;
  const mensajeHtml = overrides?.text?.trim() || "Este es un recordatorio amable de la administración. Puedes revisar el detalle y registrar tu pago desde el portal de residentes.";
  const html = construirEmailCobroHtml({ tipo: "RECORDATORIO", ...datos, portalUrl, mensaje: mensajeHtml });
  const resultado = await enviarEmail({ to: email, subject, text: mensaje, html });

  await prisma.aviso.create({
    data: {
      cobroId,
      canal: "EMAIL",
      estado: resultado.ok ? "ENVIADO" : "FALLIDO",
      mensaje,
      error: resultado.ok ? null : resultado.error ?? "Error desconocido",
    },
  });

  revalidar(cobro);
  return resultado.ok ? { ok: true } : { ok: false, error: resultado.error };
}
