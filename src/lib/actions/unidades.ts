"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { parsearUnidadesExcel } from "@/lib/excel-unidades";
import type { MedioEntrega } from "@prisma/client";
import { inferirMedioEntrega, esMedioEntrega } from "@/lib/medio-entrega";
import { generarCodigoAcceso, CODIGO_ACCESO_DIAS } from "@/lib/residente-password";
import { esArchivoExcel } from "@/lib/archivo-magic";
import {
  type FormState,
  type ImportState,
  type CodigoAccesoState,
  str,
  intOrNull,
  floatOrNull,
  emailValido,
} from "./types";

function medioEntregaDesdeForm(formData: FormData, email: string | null, telefono: string | null): MedioEntrega {
  const raw = str(formData, "medioEntrega");
  const explicito = raw && esMedioEntrega(raw) ? raw : null;
  return inferirMedioEntrega(email, telefono, explicito);
}

/** Verifica que el condominio pertenezca al usuario. Devuelve true/false. */
async function esDueñoDelCondominio(condominioId: string, userId: string) {
  const c = await prisma.condominio.findFirst({
    where: { id: condominioId, userId },
    select: { id: true },
  });
  return Boolean(c);
}

/** Verifica que la unidad pertenezca al usuario vía relación. Devuelve el condominioId o null. */
async function condominioDeUnidad(unidadId: string, userId: string) {
  const u = await prisma.unidad.findFirst({
    where: { id: unidadId, condominio: { userId } },
    select: { condominioId: true },
  });
  return u?.condominioId ?? null;
}

function esErrorUnico(e: unknown): boolean {
  return typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "P2002";
}

/** Crea una unidad y, opcionalmente, su residente. */
export async function crearUnidad(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const condominioId = str(formData, "condominioId");
  const numero = str(formData, "numero");

  if (!condominioId) return { error: "Falta el edificio." };
  if (!numero) return { error: "El número o nombre de la unidad es obligatorio." };
  if (!(await esDueñoDelCondominio(condominioId, user.id))) {
    return { error: "No encontramos el edificio o no tienes permiso." };
  }

  const nombreResidente = str(formData, "residenteNombre");
  const email = str(formData, "residenteEmail") || null;
  const telefono = str(formData, "residenteTelefono") || null;
  if (email && !emailValido(email)) return { error: "El email del residente no tiene un formato válido." };
  const medioEntrega = medioEntregaDesdeForm(formData, email, telefono);

  try {
    await prisma.unidad.create({
      data: {
        condominioId,
        numero,
        piso: intOrNull(formData, "piso"),
        metrosCuadrados: floatOrNull(formData, "metrosCuadrados"),
        residente: nombreResidente
          ? {
              create: {
                nombre: nombreResidente,
                email,
                telefono,
                medioEntrega,
              },
            }
          : undefined,
      },
    });
  } catch (e) {
    if (esErrorUnico(e)) return { error: `Ya existe una unidad "${numero}" en este edificio.` };
    throw e;
  }

  revalidatePath(`/edificios/${condominioId}`);
  return { ok: true };
}

/** Actualiza una unidad y su residente (upsert / limpieza si se vacía el nombre). */
export async function actualizarUnidad(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const unidadId = str(formData, "unidadId");
  const numero = str(formData, "numero");

  if (!unidadId) return { error: "Falta la unidad." };
  if (!numero) return { error: "El número o nombre de la unidad es obligatorio." };

  // Propiedad vía relación + saber si ya existe un residente (para poder quitarlo).
  const unidad = await prisma.unidad.findFirst({
    where: { id: unidadId, condominio: { userId: user.id } },
    select: { condominioId: true, residente: { select: { id: true } } },
  });
  if (!unidad) return { error: "No encontramos la unidad o no tienes permiso." };
  const condominioId = unidad.condominioId;

  const nombreResidente = str(formData, "residenteNombre");
  const email = str(formData, "residenteEmail") || null;
  const telefono = str(formData, "residenteTelefono") || null;
  if (email && !emailValido(email)) return { error: "El email del residente no tiene un formato válido." };
  const medioEntrega = medioEntregaDesdeForm(formData, email, telefono);

  try {
    await prisma.unidad.update({
      where: { id: unidadId },
      data: {
        numero,
        piso: intOrNull(formData, "piso"),
        metrosCuadrados: floatOrNull(formData, "metrosCuadrados"),
        residente: nombreResidente
          ? {
              upsert: {
                create: { nombre: nombreResidente, email, telefono, medioEntrega },
                update: { nombre: nombreResidente, email, telefono, medioEntrega },
              },
            }
          : unidad.residente
            ? { delete: true } // se vació el nombre y había residente: se desvincula
            : undefined, // sin residente antes y sin nombre: nada que hacer
      },
    });
  } catch (e) {
    if (esErrorUnico(e)) return { error: `Ya existe una unidad "${numero}" en este edificio.` };
    throw e;
  }

  revalidatePath(`/edificios/${condominioId}`);
  return { ok: true };
}

/** Elimina una unidad. Bloquea si tiene cobros (para no perder historial). */
export async function eliminarUnidad(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const unidadId = str(formData, "unidadId");
  if (!unidadId) return { error: "Falta la unidad." };

  const condominioId = await condominioDeUnidad(unidadId, user.id);
  if (!condominioId) return { error: "No encontramos la unidad o no tienes permiso." };

  const cobros = await prisma.cobro.count({ where: { unidadId } });
  if (cobros > 0) {
    return {
      error: "No puedes eliminar una unidad que ya tiene cobros registrados. Puedes editarla en su lugar.",
    };
  }

  await prisma.unidad.delete({ where: { id: unidadId } });
  revalidatePath(`/edificios/${condominioId}`);
  return { ok: true };
}

/**
 * Genera un código de invitación de un solo uso para que un residente cree su propia
 * contraseña en /portal/login/password, sin depender de que le llegue un correo. El
 * administrador lo comparte por el medio que quiera (WhatsApp, impreso, en persona).
 */
export async function generarCodigoAccesoResidente(
  _prev: CodigoAccesoState,
  formData: FormData
): Promise<CodigoAccesoState> {
  const user = await requireUser();
  const residenteId = str(formData, "residenteId");
  if (!residenteId) return { error: "Falta el residente." };

  const residente = await prisma.residente.findFirst({
    where: { id: residenteId, unidad: { condominio: { userId: user.id } } },
    select: {
      id: true,
      email: true,
      unidad: { select: { condominioId: true, condominio: { select: { esDemo: true } } } },
    },
  });
  if (!residente) return { error: "No encontramos el residente o no tienes permiso." };
  if (user.esDemo || residente.unidad.condominio.esDemo) {
    return { error: "Los accesos de residentes están desactivados en modo demo." };
  }
  if (!residente.email) {
    return { error: "Este residente no tiene email cargado — agrégalo primero, el código se valida junto con el email." };
  }

  const codigo = generarCodigoAcceso();
  const expira = new Date(Date.now() + CODIGO_ACCESO_DIAS * 24 * 60 * 60 * 1000);
  await prisma.residente.update({
    where: { id: residenteId },
    data: { codigoAcceso: codigo, codigoAccesoExpira: expira },
  });

  revalidatePath(`/edificios/${residente.unidad.condominioId}`);
  return { ok: true, codigo, expira: expira.toISOString() };
}

/**
 * Carga masiva de unidades desde un .xlsx (crea las que no existen, actualiza las que ya
 * existen por número). Si una fila viene sin datos de residente, NO borra el residente que
 * ya tuviera esa unidad — solo se toca el residente cuando la fila trae un nombre.
 */
export async function importarUnidadesExcel(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const user = await requireUser();
  if (user.esDemo) return { error: "La importación de planillas está desactivada en modo demo." };
  const condominioId = str(formData, "condominioId");
  if (!condominioId) return { error: "Falta el edificio." };
  const condominio = await prisma.condominio.findFirst({
    where: { id: condominioId, userId: user.id },
    select: { id: true, esDemo: true },
  });
  if (!condominio) {
    return { error: "No encontramos el edificio o no tienes permiso." };
  }
  if (condominio.esDemo) return { error: "La importación de planillas está desactivada en modo demo." };

  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) {
    return { error: "Selecciona un archivo .xlsx para subir." };
  }
  if (archivo.size > 5 * 1024 * 1024) {
    return { error: "El archivo es demasiado grande (máx. 5 MB)." };
  }

  const buffer = Buffer.from(await archivo.arrayBuffer());
  if (!esArchivoExcel(buffer)) return { error: "El archivo no parece ser un libro Excel válido." };
  const filas = parsearUnidadesExcel(buffer);
  if (!Array.isArray(filas)) return { error: filas.error };

  const validas = filas.filter((f) => f.ok);
  const erroresFilas = filas.filter((f) => !f.ok).map((f) => ({ fila: f.fila, error: f.error }));
  if (validas.length === 0) return { error: "Ninguna fila del archivo es válida.", erroresFilas };

  const existentes = new Set(
    (await prisma.unidad.findMany({ where: { condominioId }, select: { numero: true } })).map((u) => u.numero)
  );

  const operaciones = validas.map((f) => {
    const u = f.unidad;
    const residenteData = u.residenteNombre
      ? { nombre: u.residenteNombre, email: u.residenteEmail || null, telefono: u.residenteTelefono || null }
      : null;

    return prisma.unidad.upsert({
      where: { condominioId_numero: { condominioId, numero: u.numero } },
      create: {
        condominioId,
        numero: u.numero,
        piso: u.piso,
        metrosCuadrados: u.metrosCuadrados,
        residente: residenteData ? { create: residenteData } : undefined,
      },
      update: {
        piso: u.piso,
        metrosCuadrados: u.metrosCuadrados,
        residente: residenteData ? { upsert: { create: residenteData, update: residenteData } } : undefined,
      },
    });
  });

  await prisma.$transaction(operaciones);

  const creados = validas.filter((f) => f.ok && !existentes.has(f.unidad.numero)).length;
  const actualizados = validas.length - creados;

  revalidatePath(`/edificios/${condominioId}`);
  return { ok: true, creados, actualizados, erroresFilas };
}
