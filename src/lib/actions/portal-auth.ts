"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  crearTokenAcceso,
  cerrarSesionResidente,
  crearSesionResidente,
  establecerCookieSesionResidente,
  nuevaSesionResidente,
} from "@/lib/residente-session";
import { hashPassword, verificarPassword, normalizarCodigo } from "@/lib/residente-password";
import { enviarEmail, emailConfigurado } from "@/lib/email";
import { type FormState, str, emailValido } from "./types";
import { ipDesdeHeaders, permitirEnvioMagicLink, permitirIntentoPortal } from "@/lib/auth-rate-limit";

function baseUrl(): string {
  return (process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "");
}

/**
 * Manda el magic link de acceso al portal. Siempre responde igual (ok) exista o no ese
 * email como residente — así nadie puede usar este formulario para averiguar si un correo
 * está registrado en algún condominio.
 */
export async function solicitarAccesoResidente(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = str(formData, "email").toLowerCase();
  if (!email || !emailValido(email)) return { error: "Ingresa un email válido." };

  const requestHeaders = await headers();
  const permitido = await permitirEnvioMagicLink(email, ipDesdeHeaders(requestHeaders)).catch(() => false);
  if (!permitido) return { error: "Demasiados intentos. Espera unos minutos antes de pedir otro link." };

  if (!emailConfigurado()) {
    return { error: "El acceso al portal todavía no está configurado. Contacta a tu administrador." };
  }

  // El email no es único por residente (una misma persona puede tener el mismo correo
  // cargado en varias unidades) — sin orderBy, qué unidad devuelve findFirst no está
  // garantizado. Se fija un orden estable y se aclara la unidad en el correo para que,
  // si tiene más de una, sepa a cuál entra este link (para la otra, pedir un código
  // específico de esa unidad — ver crearPasswordConCodigo).
  const residente = await prisma.residente.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      nombre: true,
      unidad: { select: { numero: true, condominio: { select: { nombre: true, esDemo: true } } } },
    },
  });

  if (residente && !residente.unidad.condominio.esDemo) {
    const token = await crearTokenAcceso(residente.id);
    const link = `${baseUrl()}/portal/verificar?token=${token}`;
    const resultado = await enviarEmail({
      to: email,
      subject: `Tu acceso a CondoSync — ${residente.unidad.condominio.nombre}, unidad ${residente.unidad.numero}`,
      text:
        `Hola ${residente.nombre} 👋\n\n` +
        `Haz clic en este link para entrar a tu portal de residente de la unidad ${residente.unidad.numero} ` +
        `(${residente.unidad.condominio.nombre}), válido por 20 minutos:\n\n${link}\n\n` +
        `¿Tienes más de una unidad con este mismo correo? Este link es solo para la unidad ${residente.unidad.numero}. ` +
        `Para entrar a otra, pídele a tu administrador un código de acceso específico de esa unidad.\n\n` +
        `Si no lo solicitaste tú, ignora este mensaje.`,
    });
    // No exponemos el error al usuario (mismo mensaje siempre, ver comentario de arriba),
    // pero sí lo logueamos: si no, un fallo de Resend queda completamente invisible.
    if (!resultado.ok) {
      console.error("[portal-auth] Falló el envío del magic link.");
    }
  }

  return { ok: true };
}

/**
 * Activa el acceso por contraseña con el código de invitación que le dio el administrador
 * (ver generarCodigoAccesoResidente en actions/unidades.ts). No depende de que llegue correo.
 */
export async function crearPasswordConCodigo(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = str(formData, "email").toLowerCase();
  const codigo = normalizarCodigo(str(formData, "codigo"));
  const password = str(formData, "password");
  const confirmar = str(formData, "confirmar");

  if (!email || !emailValido(email)) return { error: "Ingresa un email válido." };
  if (!codigo) return { error: "Ingresa el código que te dio tu administrador." };
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };
  if (password !== confirmar) return { error: "Las contraseñas no coinciden." };

  const requestHeaders = await headers();
  const permitido = await permitirIntentoPortal("codigo", email, ipDesdeHeaders(requestHeaders)).catch(() => false);
  if (!permitido) return { error: "Demasiados intentos. Espera unos minutos antes de probar otro código." };

  // El email no es único por residente (una misma persona puede tener varias unidades
  // con el mismo correo cargado) — hay que filtrar por email Y código juntos, si no
  // findFirst puede traer una unidad distinta a la que el administrador le generó el código.
  const residente = await prisma.residente.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, codigoAcceso: codigo },
    select: { id: true, codigoAccesoExpira: true },
  });

  const now = new Date();
  const codigoValido = Boolean(residente?.codigoAccesoExpira) && residente!.codigoAccesoExpira! > now;

  if (!residente || !codigoValido) {
    return { error: "Email o código incorrecto (o el código venció). Pídele uno nuevo a tu administrador." };
  }

  const sesion = nuevaSesionResidente(now);
  const passwordHash = hashPassword(password);
  const consumido = await prisma.$transaction(async (tx) => {
    const actualizado = await tx.residente.updateMany({
      where: {
        id: residente.id,
        codigoAcceso: codigo,
        codigoAccesoExpira: { gt: now },
      },
      data: {
        passwordHash,
        codigoAcceso: null,
        codigoAccesoExpira: null,
        emailVerificadoEn: now,
      },
    });
    if (actualizado.count !== 1) return false;

    await tx.sesionResidente.create({
      data: { token: sesion.token, expires: sesion.expires, residenteId: residente.id },
    });
    return true;
  });

  if (!consumido) {
    return { error: "Email o código incorrecto (o el código venció). Pídele uno nuevo a tu administrador." };
  }

  await establecerCookieSesionResidente(sesion.token);
  redirect("/portal");
}

/** Login de residente con email + contraseña — alternativa que no depende de correo ni Google. */
export async function iniciarSesionConPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = str(formData, "email").toLowerCase();
  const password = str(formData, "password");
  if (!email || !password) return { error: "Ingresa tu email y tu contraseña." };

  const requestHeaders = await headers();
  const permitido = await permitirIntentoPortal("password", email, ipDesdeHeaders(requestHeaders)).catch(() => false);
  if (!permitido) return { error: "Demasiados intentos. Espera unos minutos antes de volver a probar." };

  // El email no es único por residente: si la misma persona activó contraseña en más de
  // una unidad con el mismo correo, hay que probar la contraseña contra cada una y entrar
  // a la que efectivamente matchea, no a "la primera que encuentre" (esa podía no tener
  // contraseña, o tener otra, y tirar "incorrectos" con una contraseña que sí era válida).
  const candidatos = await prisma.residente.findMany({
    where: { email: { equals: email, mode: "insensitive" }, passwordHash: { not: null } },
    orderBy: { createdAt: "asc" },
    select: { id: true, passwordHash: true },
  });

  const residente = candidatos.find((c) => verificarPassword(password, c.passwordHash!));

  if (!residente) {
    return { error: "Email o contraseña incorrectos." };
  }

  await crearSesionResidente(residente.id);
  redirect("/portal");
}

/** Cierra la sesión del residente y vuelve al login. */
export async function salirPortalResidente(): Promise<void> {
  await cerrarSesionResidente();
  redirect("/portal/login");
}
