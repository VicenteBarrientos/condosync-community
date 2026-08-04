import type { PropuestaImportacion } from "./ia-import";

export type ValidacionImportacion = {
  errores: string[];
  advertencias: string[];
  puedeConfirmar: boolean;
};

export function validarPropuestaImportacion(propuesta: PropuestaImportacion): ValidacionImportacion {
  const errores: string[] = [];
  const advertencias: string[] = [];

  const coeficientes = propuesta.unidades
    .map((u) => u.coeficientePct)
    .filter((value): value is number => value != null && Number.isFinite(value));

  if (coeficientes.length > 0) {
    const totalCoef = coeficientes.reduce((sum, value) => sum + value, 0);
    if (Math.abs(totalCoef - 100) > 0.5) {
      errores.push(`Los coeficientes suman ${totalCoef.toFixed(2)}%, pero deberían sumar 100%.`);
    }
  }

  const totalPartidas = propuesta.periodos.reduce((sum, periodo) => {
    return sum + periodo.partidas.reduce((subtotal, partida) => subtotal + (Number.isFinite(partida.monto) ? partida.monto : 0), 0);
  }, 0);

  if (totalPartidas <= 0) {
    advertencias.push("No se detectaron montos válidos en las partidas del periodo.");
  }

  if (propuesta.unidades.length > 0 && propuesta.unidades.every((u) => u.coeficientePct == null && u.montoHistorico == null)) {
    advertencias.push("No se identificaron coeficientes ni montos históricos explícitos para las unidades.");
  }

  return {
    errores,
    advertencias,
    puedeConfirmar: errores.length === 0,
  };
}
