import type { ResultadosVotacion } from "@/lib/votaciones";

/** Barras de resultados: conteo simple + % ponderado por coeficiente (si el edificio lo tiene). */
export function ResultadosVotacionView({
  resultados,
  opcionVotadaId,
}: {
  resultados: ResultadosVotacion;
  /** Marca la opción que votó la unidad del lector (portal). */
  opcionVotadaId?: string | null;
}) {
  const conCoef = resultados.opciones.some((o) => o.pctCoef !== null);
  const maxPct = Math.max(1, ...resultados.opciones.map((o) => (conCoef ? o.pctCoef ?? 0 : o.pctVotos)));

  return (
    <div>
      <div className="space-y-2">
        {resultados.opciones.map((o) => {
          const pct = conCoef ? o.pctCoef ?? 0 : o.pctVotos;
          return (
            <div key={o.opcionId}>
              <div className="mb-0.5 flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate text-gray-700">
                  {o.texto}
                  {opcionVotadaId === o.opcionId && (
                    <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">tu voto</span>
                  )}
                </span>
                <span className="shrink-0 text-xs text-gray-500">
                  {o.votos} voto{o.votos !== 1 ? "s" : ""}
                  {o.pctCoef !== null && (
                    <span className="ml-1 font-semibold text-gray-700">· {o.pctCoef.toFixed(1).replace(".", ",")}% coef.</span>
                  )}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full bg-blue-600"
                  style={{ width: `${Math.round((pct / maxPct) * 100)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-gray-400">
        Participación: {resultados.totalVotos} de {resultados.totalUnidades} unidades
        {resultados.pctCoefParticipacion !== null &&
          ` (${resultados.pctCoefParticipacion.toFixed(1).replace(".", ",")}% de los coeficientes)`}
        {conCoef && " · El % ponderado es sobre el total de coeficientes del edificio."}
      </p>
    </div>
  );
}
