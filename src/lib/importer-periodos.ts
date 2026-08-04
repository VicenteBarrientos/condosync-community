import type { PeriodoGastoInterpretado, PropuestaImportacion } from "./ia-import";

export type ResultadoNormalizacionPeriodos = {
  periodos: PeriodoGastoInterpretado[];
  advertencias: string[];
  errores: string[];
};

export function normalizarPeriodos(propuesta: PropuestaImportacion): ResultadoNormalizacionPeriodos {
  const periodosCrudos =
    Array.isArray(propuesta.periodos) && propuesta.periodos.length > 0
      ? propuesta.periodos
      : propuesta.partidas?.length > 0 && propuesta.mes && propuesta.anio
        ? [{ mes: propuesta.mes, anio: propuesta.anio, partidas: propuesta.partidas }]
        : [];

  const periodos = new Map<string, PeriodoGastoInterpretado>();
  const advertencias: string[] = [];
  const errores: string[] = [];

  for (const periodo of periodosCrudos) {
    if (!periodo?.mes || !periodo?.anio || periodo.mes < 1 || periodo.mes > 12 || !Array.isArray(periodo.partidas)) {
      errores.push(`Se encontró un periodo inválido en la propuesta.`);
      continue;
    }

    const key = `${periodo.anio}-${periodo.mes}`;
    if (periodos.has(key)) {
      errores.push(`El periodo ${periodo.mes}/${periodo.anio} venía repetido en el Excel; se debe resolver antes de importar.`);
      continue;
    }

    periodos.set(key, periodo);
  }

  if (periodos.size === 0) {
    errores.push("No se pudieron identificar periodos válidos de gasto común para importar.");
  }

  return {
    periodos: [...periodos.values()].sort((a, b) => a.anio * 12 + a.mes - (b.anio * 12 + b.mes)),
    advertencias,
    errores,
  };
}
