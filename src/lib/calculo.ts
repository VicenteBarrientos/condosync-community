/**
 * Motor de cálculo de gastos comunes — funciones puras, sin Prisma ni I/O,
 * para poder verificar la fórmula con regresiones determinísticas sin base de datos.
 *
 * Fórmula (verificada al peso por scripts/verificar-formula.ts):
 *   cuota_base(unidad)    = Σ [ partida.monto × coeficiente(unidad, esquema_de_la_partida) ]
 *   fondo_reserva(unidad) = cuota_base × %fondo            [modo PORCENTAJE]
 *                         = monto_fijo(unidad)             [modo MONTO_FIJO]
 *   saldo_anterior(unidad)= total del último cobro PENDIENTE de meses previos
 *   interes(unidad)       = saldo_anterior × tasa_mora     [solo si el saldo ya venció]
 *   total                 = cuota_base + fondo_reserva + saldo_anterior + interes
 *
 * El cálculo interno usa decimales (como las planillas) y se redondea a Int CLP
 * recién al persistir, con redondearDesglose().
 */

/** 100% en la escala de Coeficiente.valor: millonésimas de porcentaje (4,696952% = 4_696_952). */
export const ESCALA_COEFICIENTE = 100_000_000;

/** Tasa de mora por defecto: 103 basis points = 1,03% mensual. */
export const TASA_MORA_DEFAULT_BP = 103;

export type ModoRepartoCalc = "PORCENTAJE" | "MONTO_FIJO";

export type PartidaCalc = {
  monto: number; // CLP
  esquemaId: string | null; // null = esquema default del condominio
};

export type EsquemaCalc = {
  id: string;
  modo: ModoRepartoCalc;
  esDefault: boolean;
  /** unidadId → valor (millonésimas de % si PORCENTAJE, CLP si MONTO_FIJO). */
  valores: ReadonlyMap<string, number>;
};

export type FondoReservaCalc =
  | { modo: "PORCENTAJE"; basisPoints: number } // 1000 = 10% de la cuota base
  | { modo: "MONTO_FIJO"; esquemaId: string } // CLP por unidad, definido como Coeficiente del esquema
  | null; // sin fondo de reserva

/** Desglose con decimales (fiel a la planilla); redondear solo al persistir. */
export type DesgloseDecimal = {
  cuotaBase: number;
  fondoReserva: number;
  saldoAnterior: number;
  interes: number;
  total: number;
};

/** Desglose en Int CLP, listo para guardar en Cobro. Invariante: monto = suma de las 4 partes. */
export type DesgloseCLP = {
  montoCuota: number;
  montoFondo: number;
  saldoAnterior: number;
  interes: number;
  monto: number;
};

/** Convierte un porcentaje humano (ej. 4.696952) al valor Int del Coeficiente. */
export function porcentajeAValor(pct: number): number {
  return Math.round(pct * 1_000_000);
}

/** Convierte el valor Int del Coeficiente a porcentaje humano. */
export function valorAPorcentaje(valor: number): number {
  return valor / 1_000_000;
}

export function calcularDesglose(args: {
  unidadId: string;
  partidas: PartidaCalc[];
  esquemas: EsquemaCalc[];
  fondo: FondoReservaCalc;
  /** CLP; se acepta decimal para verificar contra planillas históricas. */
  saldoAnterior: number;
  /** ¿El saldo anterior ya venció? Solo entonces corre el interés por mora. */
  saldoVencido: boolean;
  tasaMoraBasisPoints: number;
}): DesgloseDecimal {
  const { unidadId, partidas, esquemas, fondo, saldoAnterior, saldoVencido, tasaMoraBasisPoints } = args;

  const porId = new Map(esquemas.map((e) => [e.id, e]));
  const esquemaDefault = esquemas.find((e) => e.esDefault) ?? esquemas[0] ?? null;

  let cuotaBase = 0;
  for (const p of partidas) {
    const esquema = (p.esquemaId ? porId.get(p.esquemaId) : null) ?? esquemaDefault;
    if (!esquema) continue; // sin esquema no hay cómo repartir; queda en 0 (se reporta como advertencia arriba)
    const valor = esquema.valores.get(unidadId) ?? 0;
    cuotaBase += esquema.modo === "PORCENTAJE" ? (p.monto * valor) / ESCALA_COEFICIENTE : valor;
  }

  let fondoReserva = 0;
  if (fondo?.modo === "PORCENTAJE") {
    fondoReserva = (cuotaBase * fondo.basisPoints) / 10_000;
  } else if (fondo?.modo === "MONTO_FIJO") {
    fondoReserva = porId.get(fondo.esquemaId)?.valores.get(unidadId) ?? 0;
  }

  const interes = saldoVencido ? (saldoAnterior * tasaMoraBasisPoints) / 10_000 : 0;

  return {
    cuotaBase,
    fondoReserva,
    saldoAnterior,
    interes,
    total: cuotaBase + fondoReserva + saldoAnterior + interes,
  };
}

/**
 * Redondea a Int CLP para guardar en Cobro. El total se recalcula como suma de las
 * partes ya redondeadas para que el desglose siempre cuadre en la UI y los avisos.
 */
export function redondearDesglose(d: DesgloseDecimal): DesgloseCLP {
  const montoCuota = Math.round(d.cuotaBase);
  const montoFondo = Math.round(d.fondoReserva);
  const saldoAnterior = Math.round(d.saldoAnterior);
  const interes = Math.round(d.interes);
  return { montoCuota, montoFondo, saldoAnterior, interes, monto: montoCuota + montoFondo + saldoAnterior + interes };
}

/**
 * Reparte un total decimal entre varios valores como enteros, preservando la suma exacta
 * (método del mayor resto): cada valor se redondea hacia abajo y los pesos que faltan para
 * llegar al total se reparten de a uno entre quienes tenían la parte decimal más alta.
 *
 * Redondear cada unidad por separado (Math.round independiente) puede dejar la suma de las
 * cuotas unos pesos por arriba o abajo de lo que realmente se ingresó como gasto del mes —
 * un desfase chico pero que un administrador que cuadra caja sí nota. Este método lo evita.
 */
export function distribuirRedondeo(valores: number[]): number[] {
  if (valores.length === 0) return [];
  const pisos = valores.map((v) => Math.floor(v));
  const totalEsperado = Math.round(valores.reduce((s, v) => s + v, 0));
  let faltante = totalEsperado - pisos.reduce((s, v) => s + v, 0);

  const orden = valores
    .map((v, i) => ({ i, resto: v - pisos[i] }))
    .sort((a, b) => b.resto - a.resto);

  const resultado = [...pisos];
  for (let k = 0; k < orden.length && faltante > 0; k++, faltante--) {
    resultado[orden[k].i] += 1;
  }
  // Caso borde (no debería darse con Math.floor, pero por robustez ante errores de precisión flotante).
  for (let k = orden.length - 1; k >= 0 && faltante < 0; k--, faltante++) {
    resultado[orden[k].i] -= 1;
  }
  return resultado;
}

/**
 * Suma de un esquema PORCENTAJE, para validar que ande cerca de 100%.
 * Se toleran pequeñas diferencias de captura: es advertencia, no bloqueo.
 */
export function validarSumaEsquema(valores: Iterable<number>): { sumaPorcentaje: number; cuadra: boolean } {
  let suma = 0;
  for (const v of valores) suma += v;
  const sumaPorcentaje = valorAPorcentaje(suma);
  return { sumaPorcentaje, cuadra: Math.abs(sumaPorcentaje - 100) <= 0.01 };
}
