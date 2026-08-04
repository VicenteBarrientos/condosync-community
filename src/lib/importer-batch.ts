import type { PropuestaImportacion } from "./ia-import";

export type ResumenLoteImportacion = {
  origen: string;
  unidades: number;
  periodos: number;
  partidas: number;
  montoTotal: number;
  fechaVencimientoDia: number | null;
};

export function crearResumenLoteImportacion(propuesta: PropuestaImportacion): ResumenLoteImportacion {
  const partidas = propuesta.periodos.reduce((sum, periodo) => sum + periodo.partidas.length, 0);
  const montoTotal = propuesta.periodos.reduce((sum, periodo) => {
    return sum + periodo.partidas.reduce((subtotal, partida) => subtotal + partida.monto, 0);
  }, 0);

  return {
    origen: "IA",
    unidades: propuesta.unidades.length,
    periodos: propuesta.periodos.length,
    partidas,
    montoTotal,
    fechaVencimientoDia: propuesta.fechaVencimientoDia,
  };
}
