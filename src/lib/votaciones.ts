import { valorAPorcentaje } from "./calculo";

/** Una votación se considera cerrada si el admin la cerró o si pasó su fecha de cierre. */
export function votacionCerrada(
  v: { estado: "ABIERTA" | "CERRADA"; fechaCierre: Date | null },
  ahora: Date = new Date()
): boolean {
  return v.estado === "CERRADA" || (v.fechaCierre != null && v.fechaCierre.getTime() < ahora.getTime());
}

export type ResultadoOpcion = {
  opcionId: string;
  texto: string;
  votos: number;
  /** % sobre las unidades que votaron (conteo simple). */
  pctVotos: number;
  /** % del total de coeficientes del edificio (ponderado, como en asamblea). null si el
   *  edificio no tiene esquema default PORCENTAJE con coeficientes. */
  pctCoef: number | null;
};

export type ResultadosVotacion = {
  opciones: ResultadoOpcion[];
  totalVotos: number;
  totalUnidades: number;
  /** % de participación ponderada por coeficiente (null si no hay coeficientes). */
  pctCoefParticipacion: number | null;
};

/**
 * Agrega los votos por opción, con doble lectura: conteo simple (1 voto = 1 unidad) y
 * ponderado por coeficiente de copropiedad — la forma legal de contar en asambleas chilenas.
 */
export function calcularResultados(args: {
  opciones: { id: string; texto: string }[];
  votos: { opcionId: string; unidadId: string }[];
  totalUnidades: number;
  /** unidadId → valor del coeficiente default (millonésimas de %), o null si no hay. */
  coeficientes: ReadonlyMap<string, number> | null;
}): ResultadosVotacion {
  const { opciones, votos, totalUnidades, coeficientes } = args;
  const totalVotos = votos.length;

  const resultados: ResultadoOpcion[] = opciones.map((o) => {
    const votosOpcion = votos.filter((v) => v.opcionId === o.id);
    const coefSum = coeficientes
      ? votosOpcion.reduce((s, v) => s + (coeficientes.get(v.unidadId) ?? 0), 0)
      : null;
    return {
      opcionId: o.id,
      texto: o.texto,
      votos: votosOpcion.length,
      pctVotos: totalVotos > 0 ? Math.round((votosOpcion.length / totalVotos) * 100) : 0,
      pctCoef: coefSum !== null ? Math.round(valorAPorcentaje(coefSum) * 10) / 10 : null,
    };
  });

  const coefParticipacion = coeficientes
    ? votos.reduce((s, v) => s + (coeficientes.get(v.unidadId) ?? 0), 0)
    : null;

  return {
    opciones: resultados,
    totalVotos,
    totalUnidades,
    pctCoefParticipacion:
      coefParticipacion !== null ? Math.round(valorAPorcentaje(coefParticipacion) * 10) / 10 : null,
  };
}
