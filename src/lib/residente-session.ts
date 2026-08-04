import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";

/**
 * Portal de residentes: acceso sin contraseña (magic link por email). El residente no crea
 * una cuenta desde cero — reclama el registro que el administrador ya cargó (con su email),
 * verificando que es dueño de ese correo. Sesión propia, separada de NextAuth y del modo demo.
 */
export const RESIDENTE_COOKIE = "condosync_residente";
const SESION_DIAS = 30;
const TOKEN_ACCESO_MINUTOS = 20;

export type ResidenteActual = {
  id: string;
  nombre: string;
  email: string | null;
  telefono: string | null;
  unidad: { id: string; numero: string; condominio: { id: string; nombre: string; esDemo: boolean } };
};

function generarToken(): string {
  return randomBytes(32).toString("hex");
}

export type NuevaSesionResidente = { token: string; expires: Date };

/** Genera los datos de sesión para poder persistirlos dentro de una transacción mayor. */
export function nuevaSesionResidente(now = new Date()): NuevaSesionResidente {
  return {
    token: generarToken(),
    expires: new Date(now.getTime() + SESION_DIAS * 24 * 60 * 60 * 1000),
  };
}

/** Genera un token de acceso (magic link) de corta duración para un residente. */
export async function crearTokenAcceso(residenteId: string): Promise<string> {
  const token = generarToken();
  await prisma.tokenAccesoResidente.create({
    data: { token, residenteId, expires: new Date(Date.now() + TOKEN_ACCESO_MINUTOS * 60 * 1000) },
  });
  return token;
}

/** Crea una sesión de 30 días para un residente ya verificado y la deja en cookie. */
export async function crearSesionResidente(residenteId: string): Promise<void> {
  const sesion = nuevaSesionResidente();
  await prisma.sesionResidente.create({
    data: {
      token: sesion.token,
      residenteId,
      expires: sesion.expires,
    },
  });

  await establecerCookieSesionResidente(sesion.token);
}

export async function establecerCookieSesionResidente(sesionToken: string): Promise<void> {
  const c = await cookies();
  c.set(RESIDENTE_COOKIE, sesionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESION_DIAS * 24 * 60 * 60,
  });
}

/**
 * Valida un token de acceso (de un solo uso), crea una sesión de 30 días y la deja en cookie.
 * Devuelve el residenteId si funcionó, o null si el token no existe / ya se usó / expiró.
 */
export async function canjearTokenAcceso(token: string): Promise<string | null> {
  const now = new Date();
  const sesion = nuevaSesionResidente(now);
  const residenteId = await prisma.$transaction(async (tx) => {
    const registro = await tx.tokenAccesoResidente.findUnique({ where: { token } });
    if (!registro) return null;

    const consumido = await tx.tokenAccesoResidente.updateMany({
      where: { id: registro.id, usadoEn: null, expires: { gt: now } },
      data: { usadoEn: now },
    });
    if (consumido.count !== 1) return null;

    await tx.residente.update({
      where: { id: registro.residenteId },
      data: { emailVerificadoEn: now },
    });
    await tx.sesionResidente.create({
      data: {
        token: sesion.token,
        residenteId: registro.residenteId,
        expires: sesion.expires,
      },
    });
    return registro.residenteId;
  });

  if (!residenteId) return null;
  await establecerCookieSesionResidente(sesion.token);
  return residenteId;
}

/** Residente actual según la cookie de sesión, o null si no hay sesión válida. */
export async function getResidenteActual(): Promise<ResidenteActual | null> {
  const c = await cookies();
  const token = c.get(RESIDENTE_COOKIE)?.value;
  if (!token) return null;

  const sesion = await prisma.sesionResidente.findUnique({
    where: { token },
    select: {
      expires: true,
      residente: {
        select: {
          id: true,
          nombre: true,
          email: true,
          telefono: true,
          unidad: {
            select: { id: true, numero: true, condominio: { select: { id: true, nombre: true, esDemo: true } } },
          },
        },
      },
    },
  });
  if (!sesion || sesion.expires < new Date()) return null;
  return sesion.residente;
}

/** Exige un residente con sesión activa. Si no hay, redirige a /portal/login. */
export async function requireResidente(): Promise<ResidenteActual> {
  const r = await getResidenteActual();
  if (!r) redirect("/portal/login");
  return r;
}

/** Cierra la sesión: borra el registro de SesionResidente y la cookie. */
export async function cerrarSesionResidente(): Promise<void> {
  const c = await cookies();
  const token = c.get(RESIDENTE_COOKIE)?.value;
  if (token) await prisma.sesionResidente.deleteMany({ where: { token } });
  c.delete(RESIDENTE_COOKIE);
}
