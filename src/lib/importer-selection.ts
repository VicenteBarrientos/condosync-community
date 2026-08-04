import type { PropuestaImportacion } from "./ia-import";

export function filtrarUnidadesSeleccionadas(propuesta: PropuestaImportacion, ids: Set<number>): PropuestaImportacion {
  return {
    ...propuesta,
    unidades: propuesta.unidades.filter((_, index) => ids.has(index)),
  };
}

export function filtrarPeriodosSeleccionados(propuesta: PropuestaImportacion, ids: Set<number>): PropuestaImportacion {
  return {
    ...propuesta,
    periodos: propuesta.periodos.filter((_, index) => ids.has(index)),
  };
}

export function construirSeleccionInicial(propuesta: PropuestaImportacion): { unidades: Set<number>; periodos: Set<number> } {
  return {
    unidades: new Set(propuesta.unidades.map((_, index) => index)),
    periodos: new Set(propuesta.periodos.map((_, index) => index)),
  };
}
