import type { PropuestaImportacion, UnidadInterpretada, PartidaInterpretada, PeriodoGastoInterpretado, EsquemaInterpretado } from "./ia-import";

export type ActualizacionUnidad = Partial<UnidadInterpretada>;
export type ActualizacionPartida = Partial<PartidaInterpretada>;
export type ActualizacionPeriodo = Partial<PeriodoGastoInterpretado>;
export type ActualizacionEsquema = Partial<EsquemaInterpretado>;

export function actualizarUnidadEnPropuesta(
  propuesta: PropuestaImportacion,
  index: number,
  cambios: ActualizacionUnidad
): PropuestaImportacion {
  return {
    ...propuesta,
    unidades: propuesta.unidades.map((unidad, unidadIndex) =>
      unidadIndex === index ? { ...unidad, ...cambios } : unidad
    ),
  };
}

export function actualizarEsquemaEnPropuesta(
  propuesta: PropuestaImportacion,
  index: number,
  cambios: ActualizacionEsquema
): PropuestaImportacion {
  return {
    ...propuesta,
    esquemas: (propuesta.esquemas ?? []).map((esquema, esquemaIndex) =>
      esquemaIndex === index ? { ...esquema, ...cambios } : esquema
    ),
  };
}

export function actualizarCoeficienteEnEsquema(
  propuesta: PropuestaImportacion,
  esquemaIndex: number,
  coefIndex: number,
  pct: number | null
): PropuestaImportacion {
  return {
    ...propuesta,
    esquemas: (propuesta.esquemas ?? []).map((esquema, index) =>
      index === esquemaIndex
        ? {
            ...esquema,
            coeficientes: esquema.coeficientes.map((c, i) => (i === coefIndex ? { ...c, pct: pct ?? 0 } : c)),
          }
        : esquema
    ),
  };
}

export function actualizarPartidaEnPeriodo(
  propuesta: PropuestaImportacion,
  periodoIndex: number,
  partidaIndex: number,
  cambios: ActualizacionPartida
): PropuestaImportacion {
  return {
    ...propuesta,
    periodos: propuesta.periodos.map((periodo, index) =>
      index === periodoIndex
        ? {
            ...periodo,
            partidas: periodo.partidas.map((partida, partidaIdx) =>
              partidaIdx === partidaIndex ? { ...partida, ...cambios } : partida
            ),
          }
        : periodo
    ),
  };
}
