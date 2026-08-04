"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { porcentajeAValor } from "@/lib/calculo";
import { type FormState, str } from "./types";

/** Trae un esquema verificando que pertenezca a un condominio del usuario (anti-IDOR). */
async function esquemaDelUsuario(esquemaId: string, userId: string) {
  return prisma.esquemaCoeficiente.findFirst({
    where: { id: esquemaId, condominio: { userId } },
    select: {
      id: true,
      modo: true,
      esDefault: true,
      condominioId: true,
      condominio: {
        select: { fondoReservaEsquemaId: true, unidades: { select: { id: true, numero: true } } },
      },
    },
  });
}

/**
 * Guarda los coeficientes de un esquema para todas las unidades del condominio.
 * PORCENTAJE: se ingresa % con hasta 6 decimales (4,696952). MONTO_FIJO: CLP entero.
 * Vacío o inválido se guarda como 0 (la unidad no paga esas partidas).
 */
export async function guardarCoeficientes(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const esquemaId = str(formData, "esquemaId");
  if (!esquemaId) return { error: "Falta el esquema." };

  const esquema = await esquemaDelUsuario(esquemaId, user.id);
  if (!esquema) return { error: "No encontramos el esquema o no tienes permiso." };

  const upserts = [];
  for (const unidad of esquema.condominio.unidades) {
    const crudo = str(formData, `coef_${unidad.id}`).replace(",", ".");
    const numero = crudo === "" ? 0 : Number.parseFloat(crudo);
    if (!Number.isFinite(numero) || numero < 0) {
      return { error: `Unidad ${unidad.numero}: ingresa un valor válido (número positivo o vacío).` };
    }

    let valor: number;
    if (esquema.modo === "PORCENTAJE") {
      if (numero > 100) return { error: `Unidad ${unidad.numero}: el coeficiente no puede superar 100%.` };
      valor = porcentajeAValor(numero);
    } else {
      if (!Number.isInteger(numero)) {
        return { error: `Unidad ${unidad.numero}: el monto fijo va en pesos enteros, sin decimales.` };
      }
      if (numero > 100_000_000) return { error: `Unidad ${unidad.numero}: monto fijo demasiado grande.` };
      valor = numero;
    }

    upserts.push(
      prisma.coeficiente.upsert({
        where: { esquemaId_unidadId: { esquemaId, unidadId: unidad.id } },
        create: { esquemaId, unidadId: unidad.id, valor },
        update: { valor },
      })
    );
  }

  await prisma.$transaction(upserts);
  revalidatePath(`/edificios/${esquema.condominioId}/coeficientes`);
  revalidatePath(`/edificios/${esquema.condominioId}`);
  return { ok: true };
}

/** Crea un esquema de coeficientes. El primero de un condominio queda como default. */
export async function crearEsquema(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const condominioId = str(formData, "condominioId");
  const nombre = str(formData, "nombre");
  const modo = str(formData, "modo");

  if (!condominioId) return { error: "Falta el edificio." };
  if (!nombre) return { error: "Dale un nombre al esquema (ej: Agua)." };
  if (nombre.length > 50) return { error: "El nombre es demasiado largo (máx. 50)." };
  if (modo !== "PORCENTAJE" && modo !== "MONTO_FIJO") return { error: "Selecciona cómo se reparte." };

  const condominio = await prisma.condominio.findFirst({
    where: { id: condominioId, userId: user.id },
    select: { id: true, esquemasCoeficiente: { select: { id: true }, take: 1 } },
  });
  if (!condominio) return { error: "No encontramos el edificio o no tienes permiso." };

  await prisma.esquemaCoeficiente.create({
    data: {
      nombre,
      modo,
      condominioId,
      esDefault: condominio.esquemasCoeficiente.length === 0,
    },
  });

  revalidatePath(`/edificios/${condominioId}/coeficientes`);
  return { ok: true };
}

/** Elimina un esquema (sus partidas pasadas quedan apuntando al default). No se puede borrar el default. */
export async function eliminarEsquema(formData: FormData): Promise<void> {
  const user = await requireUser();
  const esquemaId = str(formData, "esquemaId");
  if (!esquemaId) return;

  const esquema = await esquemaDelUsuario(esquemaId, user.id);
  if (!esquema) return;
  if (esquema.esDefault) return; // el default no se borra
  if (esquema.condominio.fondoReservaEsquemaId === esquemaId) return; // lo usa el fondo de reserva

  await prisma.esquemaCoeficiente.delete({ where: { id: esquemaId } });
  revalidatePath(`/edificios/${esquema.condominioId}/coeficientes`);
}

/**
 * Configura el fondo de reserva y la tasa de mora del condominio.
 * modo: "SIN" | "PORCENTAJE" (% de la cuota base) | "MONTO_FIJO" (CLP por unidad según un esquema).
 */
export async function guardarFondoReserva(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const condominioId = str(formData, "condominioId");
  const modo = str(formData, "modo");

  if (!condominioId) return { error: "Falta el edificio." };

  const condominio = await prisma.condominio.findFirst({
    where: { id: condominioId, userId: user.id },
    select: { id: true, esquemasCoeficiente: { select: { id: true, modo: true } } },
  });
  if (!condominio) return { error: "No encontramos el edificio o no tienes permiso." };

  // Tasa de mora: % mensual con hasta 2 decimales → basis points (1,03% → 103).
  const moraCrudo = str(formData, "tasaMora").replace(",", ".");
  const moraPct = moraCrudo === "" ? null : Number.parseFloat(moraCrudo);
  if (moraPct !== null && (!Number.isFinite(moraPct) || moraPct < 0 || moraPct > 100)) {
    return { error: "La tasa de mora debe ser un % entre 0 y 100." };
  }
  const tasaMoraBasisPoints = moraPct === null ? undefined : Math.round(moraPct * 100);

  if (modo === "SIN") {
    await prisma.condominio.update({
      where: { id: condominioId },
      data: { fondoReservaModo: null, fondoReservaValor: null, fondoReservaEsquemaId: null, tasaMoraBasisPoints },
    });
  } else if (modo === "PORCENTAJE") {
    const pctCrudo = str(formData, "fondoPorcentaje").replace(",", ".");
    const pct = Number.parseFloat(pctCrudo);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
      return { error: "Ingresa el % del fondo de reserva (entre 0 y 100, ej: 10)." };
    }
    await prisma.condominio.update({
      where: { id: condominioId },
      data: {
        fondoReservaModo: "PORCENTAJE",
        fondoReservaValor: Math.round(pct * 100), // basis points
        fondoReservaEsquemaId: null,
        tasaMoraBasisPoints,
      },
    });
  } else if (modo === "MONTO_FIJO") {
    const esquemaId = str(formData, "fondoEsquemaId");
    const esquema = condominio.esquemasCoeficiente.find((e) => e.id === esquemaId);
    if (!esquema) return { error: "Selecciona el esquema con los montos fijos por unidad." };
    if (esquema.modo !== "MONTO_FIJO") {
      return { error: "El esquema del fondo debe ser de tipo monto fijo (CLP por unidad)." };
    }
    await prisma.condominio.update({
      where: { id: condominioId },
      data: {
        fondoReservaModo: "MONTO_FIJO",
        fondoReservaValor: null,
        fondoReservaEsquemaId: esquemaId,
        tasaMoraBasisPoints,
      },
    });
  } else {
    return { error: "Selecciona una opción de fondo de reserva." };
  }

  revalidatePath(`/edificios/${condominioId}/coeficientes`);
  return { ok: true };
}
