"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { calcularCobrosCondominio, asegurarEsquemaDefault, type PartidaNueva } from "@/lib/calculo-cobros";
import { esCategoriaPartida } from "@/lib/partidas";
import { type FormState, str, intOrNull } from "./types";
import { eliminarBlobsHuerfanos } from "@/lib/blob-lifecycle";

function esErrorUnico(e: unknown): boolean {
  return typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "P2002";
}

const MAX_PARTIDAS = 60;

/** Parsea y valida el JSON de partidas que envía el formulario. */
function parsePartidas(json: string): PartidaNueva[] | { error: string } {
  if (!json) return { error: "Agrega al menos una partida de gasto." };
  let crudo: unknown;
  try {
    crudo = JSON.parse(json);
  } catch {
    return { error: "No pudimos leer las partidas del formulario. Intenta de nuevo." };
  }
  if (!Array.isArray(crudo) || crudo.length === 0) return { error: "Agrega al menos una partida de gasto." };
  if (crudo.length > MAX_PARTIDAS) return { error: `Máximo ${MAX_PARTIDAS} partidas por mes.` };

  const partidas: PartidaNueva[] = [];
  for (const item of crudo) {
    if (typeof item !== "object" || item === null) return { error: "Partida inválida." };
    const p = item as Record<string, unknown>;
    const categoria = typeof p.categoria === "string" ? p.categoria : "";
    const descripcion = typeof p.descripcion === "string" ? p.descripcion.trim() : "";
    const monto = typeof p.monto === "number" ? p.monto : NaN;
    const esquemaId = typeof p.esquemaId === "string" && p.esquemaId !== "" ? p.esquemaId : null;

    if (!esCategoriaPartida(categoria)) return { error: "Una partida tiene una categoría inválida." };
    if (!descripcion) return { error: "Cada partida necesita una descripción (ej: SAESA, sueldo conserje)." };
    if (descripcion.length > 120) return { error: "La descripción de una partida es demasiado larga (máx. 120)." };
    if (!Number.isInteger(monto) || monto <= 0 || monto > 1_000_000_000) {
      return { error: `"${descripcion}": ingresa un monto en pesos mayor a $0 (sin decimales).` };
    }
    partidas.push({ categoria, descripcion, monto, esquemaId });
  }
  return partidas;
}

/**
 * Crea el gasto común de un mes a partir de sus partidas y genera el Cobro de cada unidad
 * con la fórmula real: cuota (partidas × coeficiente) + fondo de reserva + saldo anterior + interés.
 * Redirige al detalle del gasto recién creado.
 */
export async function crearGastoComun(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const condominioId = str(formData, "condominioId");
  const mes = intOrNull(formData, "mes");
  const anio = intOrNull(formData, "anio");
  const vencStr = str(formData, "fechaVencimiento");

  if (!condominioId) return { error: "Falta el edificio." };
  if (!mes || mes < 1 || mes > 12) return { error: "Selecciona un mes válido." };
  if (!anio || anio < 2020 || anio > 2100) return { error: "Ingresa un año válido." };

  const partidas = parsePartidas(str(formData, "partidasJson"));
  if ("error" in partidas) return partidas;

  // Propiedad + unidades + esquemas válidos en una sola consulta.
  const condominio = await prisma.condominio.findFirst({
    where: { id: condominioId, userId: user.id },
    select: {
      id: true,
      unidades: { select: { id: true } },
      esquemasCoeficiente: { select: { id: true } },
    },
  });
  if (!condominio) return { error: "No encontramos el edificio o no tienes permiso." };
  if (condominio.unidades.length === 0) {
    return { error: "Este edificio no tiene unidades. Agrega al menos una antes de crear un cobro." };
  }

  // Los esquemas de las partidas deben pertenecer a ESTE condominio (anti-IDOR).
  const esquemasValidos = new Set(condominio.esquemasCoeficiente.map((e) => e.id));
  for (const p of partidas) {
    if (p.esquemaId && !esquemasValidos.has(p.esquemaId)) {
      return { error: "Una partida usa un esquema de coeficientes que no existe en este edificio." };
    }
  }

  // Si el edificio nunca tuvo esquema (recién creado), crea el reparto equitativo por defecto
  // — mismo comportamiento de "cuota plana" que antes de partidas + coeficientes.
  if (condominio.esquemasCoeficiente.length === 0) {
    await asegurarEsquemaDefault(condominioId);
  }

  const { cobros } = await calcularCobrosCondominio({ condominioId, partidas, mes, anio });
  const montoTotal = partidas.reduce((s, p) => s + p.monto, 0);

  // El input type="date" envía "YYYY-MM-DD". Se interpreta como fin del día en hora local
  // (no medianoche UTC) para que un vencimiento el día 10 no se muestre/calcule como el 9 en Chile.
  const fechaVencimiento = vencStr ? new Date(`${vencStr}T23:59:59`) : null;

  let gastoId: string;
  try {
    // Transacción: crear el gasto con sus cobros Y marcar las multas incluidas como COBRADA
    // (vinculadas a su cobro). Si algo falla a mitad, no queda un cobro que incluye multas
    // que siguen "pendientes" (se cobrarían doble el mes siguiente).
    gastoId = await prisma.$transaction(async (tx) => {
      const gasto = await tx.gastoComun.create({
        data: {
          condominioId,
          mes,
          anio,
          montoTotal,
          descripcion: str(formData, "descripcion") || null,
          fechaVencimiento,
          partidas: {
            create: partidas.map((p) => ({
              categoria: p.categoria,
              descripcion: p.descripcion,
              monto: p.monto,
              esquemaId: p.esquemaId,
            })),
          },
          cobros: {
            create: cobros.map((c) => ({
              unidadId: c.unidadId,
              montoCuota: c.montoCuota,
              montoFondo: c.montoFondo,
              saldoAnterior: c.saldoAnterior,
              interes: c.interes,
              montoMultas: c.montoMultas,
              monto: c.monto,
              estado: "PENDIENTE" as const,
            })),
          },
        },
        include: { cobros: { select: { id: true, unidadId: true } } },
      });

      const cobroIdPorUnidad = new Map(gasto.cobros.map((c) => [c.unidadId, c.id]));
      for (const c of cobros) {
        if (c.multaIds.length === 0) continue;
        await tx.multa.updateMany({
          where: { id: { in: c.multaIds }, estado: "PENDIENTE" },
          data: { estado: "COBRADA", cobroId: cobroIdPorUnidad.get(c.unidadId) },
        });
      }
      return gasto.id;
    });
  } catch (e) {
    if (esErrorUnico(e)) return { error: "Ya existe un cobro para ese mes y año en este edificio." };
    throw e;
  }

  revalidatePath(`/edificios/${condominioId}`);
  redirect(`/edificios/${condominioId}?gasto=${gastoId}#gastos`);
}

/**
 * Corrige un gasto común ya creado (typo en un monto, falta una partida, cambiar el
 * vencimiento). Si ningún cobro del mes está PAGADO todavía, recalcula las cuotas de
 * cero con las nuevas partidas. Si ya hay pagos registrados, no toca los montos (para no
 * dejar a alguien que ya pagó debiendo un monto distinto al que transfirió) — en ese caso
 * solo se puede corregir la fecha de vencimiento y la descripción.
 */
export async function actualizarGastoComun(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const gastoId = str(formData, "gastoId");
  const vencStr = str(formData, "fechaVencimiento");
  const descripcion = str(formData, "descripcion") || null;

  if (!gastoId) return { error: "Falta el cobro." };

  const gasto = await prisma.gastoComun.findFirst({
    where: { id: gastoId, condominio: { userId: user.id } },
    select: {
      id: true,
      condominioId: true,
      mes: true,
      anio: true,
      cobros: { select: { id: true, unidadId: true, estado: true, montoMultas: true } },
    },
  });
  if (!gasto) return { error: "No encontramos el cobro o no tienes permiso." };

  const hayPagos = gasto.cobros.some((c) => c.estado === "PAGADO");

  // Si ya existe un mes POSTERIOR, ese mes ya calculó su "saldo anterior" con el monto
  // actual de este cobro. Cambiar los montos aquí lo dejaría desincronizado (el mes
  // siguiente seguiría mostrando la deuda vieja) — se bloquea, igual que con los pagos.
  const hayMesPosterior = await prisma.gastoComun.findFirst({
    where: {
      condominioId: gasto.condominioId,
      OR: [{ anio: { gt: gasto.anio } }, { anio: gasto.anio, mes: { gt: gasto.mes } }],
    },
    select: { id: true },
  });

  const fechaVencimiento = vencStr ? new Date(`${vencStr}T23:59:59`) : null;

  if (hayPagos || hayMesPosterior) {
    // Solo se corrige fecha/descripción: con pagos, para no dejar a alguien debiendo un
    // monto distinto al que ya transfirió; con mes posterior, para no desincronizar el
    // arrastre de saldo que ese mes ya calculó.
    await prisma.gastoComun.update({ where: { id: gastoId }, data: { descripcion, fechaVencimiento } });
    revalidatePath(`/edificios/${gasto.condominioId}`);
    redirect(`/edificios/${gasto.condominioId}?gasto=${gastoId}#gastos`);
  }

  const partidas = parsePartidas(str(formData, "partidasJson"));
  if ("error" in partidas) return partidas;

  const esquemasValidos = new Set(
    (
      await prisma.esquemaCoeficiente.findMany({
        where: { condominioId: gasto.condominioId },
        select: { id: true },
      })
    ).map((e) => e.id)
  );
  for (const p of partidas) {
    if (p.esquemaId && !esquemasValidos.has(p.esquemaId)) {
      return { error: "Una partida usa un esquema de coeficientes que no existe en este edificio." };
    }
  }

  const { cobros } = await calcularCobrosCondominio({
    condominioId: gasto.condominioId,
    partidas,
    mes: gasto.mes,
    anio: gasto.anio,
  });
  const montoTotal = partidas.reduce((s, p) => s + p.monto, 0);
  const existentePorUnidad = new Map(gasto.cobros.map((c) => [c.unidadId, c]));
  const comprobantesReemplazados = await prisma.comprobante.findMany({
    where: { partida: { gastoComunId: gastoId } },
    select: { url: true },
  });

  await prisma.$transaction([
    prisma.partida.deleteMany({ where: { gastoComunId: gastoId } }),
    prisma.partida.createMany({
      data: partidas.map((p) => ({
        gastoComunId: gastoId,
        categoria: p.categoria,
        descripcion: p.descripcion,
        monto: p.monto,
        esquemaId: p.esquemaId,
      })),
    }),
    prisma.gastoComun.update({ where: { id: gastoId }, data: { montoTotal, descripcion, fechaVencimiento } }),
    // Solo unidades que ya tenían Cobro en este gasto; una unidad agregada después del mes
    // no participa retroactivamente en él. Las multas del cobro NO se recalculan al editar
    // (se cargaron al crear el gasto): se preserva el montoMultas original.
    ...cobros
      .filter((c) => existentePorUnidad.has(c.unidadId))
      .map((c) => {
        const existente = existentePorUnidad.get(c.unidadId)!;
        return prisma.cobro.update({
          where: { id: existente.id },
          data: {
            montoCuota: c.montoCuota,
            montoFondo: c.montoFondo,
            saldoAnterior: c.saldoAnterior,
            interes: c.interes,
            monto: c.montoCuota + c.montoFondo + c.saldoAnterior + c.interes + existente.montoMultas,
          },
        });
      }),
  ]);
  await eliminarBlobsHuerfanos(comprobantesReemplazados.map((item) => item.url));

  revalidatePath(`/edificios/${gasto.condominioId}`);
  redirect(`/edificios/${gasto.condominioId}?gasto=${gastoId}#gastos`);
}

/** Marca un cobro como PAGADO o PENDIENTE (alterna). Verifica propiedad vía relación. */
export async function toggleCobroEstado(cobroId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();

  const cobro = await prisma.cobro.findFirst({
    where: { id: cobroId, gastoComun: { condominio: { userId: user.id } } },
    select: { id: true, estado: true, gastoComunId: true, gastoComun: { select: { condominioId: true } } },
  });
  if (!cobro) return { ok: false, error: "No encontramos el cobro o no tienes permiso." };

  const nuevoEstado = cobro.estado === "PAGADO" ? "PENDIENTE" : "PAGADO";
  await prisma.cobro.update({
    where: { id: cobroId },
    data: {
      estado: nuevoEstado,
      fechaPago: nuevoEstado === "PAGADO" ? new Date() : null,
    },
  });

  // Revalidar tanto el detalle del cobro como la página del edificio (sus tarjetas muestran totales).
  const condominioId = cobro.gastoComun.condominioId;
  revalidatePath(`/edificios/${condominioId}/cobro/${cobro.gastoComunId}`);
  revalidatePath(`/edificios/${condominioId}`);
  return { ok: true };
}

/** Elimina un gasto común completo (y sus cobros/avisos). Verifica propiedad. */
export async function eliminarGastoComun(formData: FormData): Promise<void> {
  const user = await requireUser();
  const gastoId = str(formData, "gastoId");
  if (!gastoId) return;

  const gasto = await prisma.gastoComun.findFirst({
    where: { id: gastoId, condominio: { userId: user.id } },
    select: { id: true, condominioId: true },
  });
  if (!gasto) return;

  const comprobantes = await prisma.comprobante.findMany({
    where: { partida: { gastoComunId: gastoId } },
    select: { url: true },
  });

  await prisma.$transaction([
    // Las multas incluidas en los cobros de este gasto vuelven a PENDIENTE: se cargarán
    // en el próximo gasto común en vez de perderse con el borrado.
    prisma.multa.updateMany({
      where: { estado: "COBRADA", cobro: { gastoComunId: gastoId } },
      data: { estado: "PENDIENTE", cobroId: null },
    }),
    prisma.gastoComun.delete({ where: { id: gastoId } }),
  ]);
  await eliminarBlobsHuerfanos(comprobantes.map((item) => item.url));
  revalidatePath(`/edificios/${gasto.condominioId}`);
  redirect(`/edificios/${gasto.condominioId}`);
}
