import type { CategoriaPartida, Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import {
  calcularDesglose,
  distribuirRedondeo,
  validarSumaEsquema,
  valorAPorcentaje,
  ESCALA_COEFICIENTE,
  type DesgloseCLP,
  type EsquemaCalc,
  type FondoReservaCalc,
} from "./calculo";

/**
 * Garantiza que el condominio tenga un esquema de coeficientes default: si no tiene ninguno,
 * crea "General" con reparto equitativo (100% / n° unidades) entre las unidades actuales —
 * el mismo comportamiento de "cuota plana" que tenía la app antes de partidas + coeficientes.
 * Idempotente y sin efecto si ya existe un esquema default o si el condominio no tiene unidades.
 */
export async function asegurarEsquemaDefault(condominioId: string): Promise<void> {
  const existe = await prisma.esquemaCoeficiente.findFirst({
    where: { condominioId, esDefault: true },
    select: { id: true },
  });
  if (existe) return;

  const unidades = await prisma.unidad.findMany({
    where: { condominioId },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  if (unidades.length === 0) return;

  const n = unidades.length;
  const base = Math.floor(ESCALA_COEFICIENTE / n);
  const resto = ESCALA_COEFICIENTE - base * n;

  await prisma.esquemaCoeficiente.create({
    data: {
      nombre: "General",
      modo: "PORCENTAJE",
      esDefault: true,
      condominioId,
      coeficientes: {
        create: unidades.map((u, i) => ({ unidadId: u.id, valor: base + (i < resto ? 1 : 0) })),
      },
    },
  });
}

export type PartidaNueva = {
  categoria: CategoriaPartida;
  descripcion: string;
  monto: number; // CLP
  esquemaId: string | null;
};

export type CobroCalculado = { unidadId: string; montoMultas: number; multaIds: string[] } & DesgloseCLP;

/**
 * Calcula el Cobro de cada unidad de un condominio para el gasto de un mes,
 * cargando coeficientes, config de fondo de reserva y saldos anteriores desde la base.
 *
 * Saldo anterior: se toma SOLO el último cobro (mes/año más reciente anterior al que se
 * crea) si quedó PENDIENTE. Ese monto ya arrastra la deuda e intereses de meses previos
 * (así componen las planillas), por lo que sumar todos los cobros pendientes duplicaría
 * la deuda. Si el último está PAGADO, el pago cubrió también el arrastre → saldo 0.
 */
export async function calcularCobrosCondominio(args: {
  condominioId: string;
  partidas: PartidaNueva[];
  mes: number;
  anio: number;
  ahora?: Date;
  db?: Prisma.TransactionClient;
}): Promise<{ cobros: CobroCalculado[]; advertencias: string[] }> {
  const { condominioId, partidas, mes, anio } = args;
  const db = args.db ?? prisma;
  const ahora = args.ahora ?? new Date();
  const advertencias: string[] = [];

  const condominio = await db.condominio.findUniqueOrThrow({
    where: { id: condominioId },
    select: {
      fondoReservaModo: true,
      fondoReservaValor: true,
      fondoReservaEsquemaId: true,
      tasaMoraBasisPoints: true,
      unidades: { select: { id: true, numero: true } },
      esquemasCoeficiente: {
        select: {
          id: true,
          nombre: true,
          modo: true,
          esDefault: true,
          coeficientes: { select: { unidadId: true, valor: true } },
        },
      },
    },
  });

  const esquemas: EsquemaCalc[] = condominio.esquemasCoeficiente.map((e) => ({
    id: e.id,
    modo: e.modo,
    esDefault: e.esDefault,
    valores: new Map(e.coeficientes.map((c) => [c.unidadId, c.valor])),
  }));

  if (esquemas.length === 0) {
    advertencias.push("Este edificio no tiene esquemas de coeficientes; las cuotas saldrán en $0.");
  }

  // Advertir esquemas (PORCENTAJE o MONTO_FIJO) usados por partidas o por el fondo de reserva
  // que dejen unidades sin coeficiente. El chequeo de que la suma cuadre con 100% solo aplica a
  // PORCENTAJE (MONTO_FIJO no reparte un 100%, cada unidad tiene un monto fijo propio) — pero
  // "unidad sin coeficiente = se le cobra $0 en silencio" es un riesgo real en ambos modos, así
  // que antes esto excluía sin querer todos los esquemas MONTO_FIJO de la advertencia.
  const esquemaDefault = esquemas.find((e) => e.esDefault) ?? esquemas[0] ?? null;
  const usados = new Set(
    [...partidas.map((p) => p.esquemaId ?? esquemaDefault?.id), condominio.fondoReservaEsquemaId].filter(
      Boolean
    ) as string[]
  );
  for (const e of condominio.esquemasCoeficiente) {
    if (!usados.has(e.id)) continue;
    if (e.modo === "PORCENTAJE") {
      const { sumaPorcentaje, cuadra } = validarSumaEsquema(e.coeficientes.map((c) => c.valor));
      if (!cuadra) {
        advertencias.push(
          `Los coeficientes del esquema "${e.nombre}" suman ${sumaPorcentaje.toFixed(2).replace(".", ",")}% (no 100%).`
        );
      }
    }
    const sinCoef = condominio.unidades.filter((u) => !e.coeficientes.some((c) => c.unidadId === u.id));
    if (sinCoef.length > 0) {
      advertencias.push(
        `${sinCoef.length} unidad(es) sin coeficiente en "${e.nombre}" (${sinCoef.map((u) => u.numero).join(", ")}): su cuota de esas partidas será $0.`
      );
    }
  }

  const fondo: FondoReservaCalc =
    condominio.fondoReservaModo === "PORCENTAJE" && condominio.fondoReservaValor != null
      ? { modo: "PORCENTAJE", basisPoints: condominio.fondoReservaValor }
      : condominio.fondoReservaModo === "MONTO_FIJO" && condominio.fondoReservaEsquemaId
        ? { modo: "MONTO_FIJO", esquemaId: condominio.fondoReservaEsquemaId }
        : null;

  // Último cobro anterior al mes/año objetivo, por unidad (para saldo + mora).
  const previos = await db.cobro.findMany({
    where: {
      unidad: { condominioId },
      gastoComun: { OR: [{ anio: { lt: anio } }, { anio, mes: { lt: mes } }] },
    },
    select: {
      unidadId: true,
      monto: true,
      estado: true,
      gastoComun: { select: { anio: true, mes: true, fechaVencimiento: true } },
    },
  });

  const ultimoPorUnidad = new Map<string, (typeof previos)[number]>();
  for (const c of previos) {
    const clave = c.gastoComun.anio * 100 + c.gastoComun.mes;
    const actual = ultimoPorUnidad.get(c.unidadId);
    if (!actual || clave > actual.gastoComun.anio * 100 + actual.gastoComun.mes) {
      ultimoPorUnidad.set(c.unidadId, c);
    }
  }

  // Desglose decimal por unidad (sin redondear todavía, fiel a la planilla).
  const decimales = condominio.unidades.map((u) => {
    const previo = ultimoPorUnidad.get(u.id);
    const saldoAnterior = previo?.estado === "PENDIENTE" ? previo.monto : 0;
    const venc = previo?.gastoComun.fechaVencimiento;
    const saldoVencido = saldoAnterior > 0 && venc != null && venc.getTime() < ahora.getTime();

    return calcularDesglose({
      unidadId: u.id,
      partidas,
      esquemas,
      fondo,
      saldoAnterior,
      saldoVencido,
      tasaMoraBasisPoints: condominio.tasaMoraBasisPoints,
    });
  });

  // Redondeo por mayor resto: la suma de las cuotas (y del fondo, y del interés) de todas
  // las unidades cuadra exacto con el total calculado, en vez de que cada unidad arrastre
  // su propio ±1 peso de redondeo independiente (se nota al cuadrar caja contra el total).
  const montosCuota = distribuirRedondeo(decimales.map((d) => d.cuotaBase));
  const montosFondo = distribuirRedondeo(decimales.map((d) => d.fondoReserva));
  const intereses = distribuirRedondeo(decimales.map((d) => d.interes));

  // Multas por cobrar de cada unidad: se incluyen en este cobro (fuera del motor puro —
  // la fórmula verificada contra las planillas no las contempla, son un extra CLP directo).
  const multasPendientes = await db.multa.findMany({
    where: { unidad: { condominioId }, estado: "PENDIENTE" },
    select: { id: true, monto: true, unidadId: true },
  });
  const multasPorUnidad = new Map<string, { total: number; ids: string[] }>();
  for (const m of multasPendientes) {
    const acc = multasPorUnidad.get(m.unidadId) ?? { total: 0, ids: [] };
    acc.total += m.monto;
    acc.ids.push(m.id);
    multasPorUnidad.set(m.unidadId, acc);
  }

  const cobros: CobroCalculado[] = condominio.unidades.map((u, i) => {
    const montoCuota = montosCuota[i];
    const montoFondo = montosFondo[i];
    const saldoAnterior = Math.round(decimales[i].saldoAnterior); // ya es Int (viene de Cobro.monto)
    const interes = intereses[i];
    const multas = multasPorUnidad.get(u.id) ?? { total: 0, ids: [] };
    return {
      unidadId: u.id,
      montoCuota,
      montoFondo,
      saldoAnterior,
      interes,
      montoMultas: multas.total,
      multaIds: multas.ids,
      monto: montoCuota + montoFondo + saldoAnterior + interes + multas.total,
    };
  });

  return { cobros, advertencias };
}

/** Suma de coeficientes del esquema default de un condominio, para mostrar la advertencia en la UI. */
export async function advertenciaSumaDefault(condominioId: string): Promise<string | null> {
  const esquema = await prisma.esquemaCoeficiente.findFirst({
    where: { condominioId, esDefault: true, modo: "PORCENTAJE" },
    select: { nombre: true, coeficientes: { select: { valor: true } } },
  });
  if (!esquema || esquema.coeficientes.length === 0) return null;
  const { sumaPorcentaje, cuadra } = validarSumaEsquema(esquema.coeficientes.map((c) => c.valor));
  if (cuadra) return null;
  return `Los coeficientes del esquema "${esquema.nombre}" suman ${sumaPorcentaje
    .toFixed(2)
    .replace(".", ",")}% en vez de 100%. Puedes crear el cobro igual, pero revisa la pantalla de coeficientes.`;
}

export { valorAPorcentaje };
