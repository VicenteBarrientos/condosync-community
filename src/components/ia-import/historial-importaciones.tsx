"use client";

import { useState } from "react";
import { deshacerImportacion } from "@/lib/actions/ia-import";
import {
  SortableTh,
  compareDate,
  compareNumber,
  compareText,
  useSortState,
  useSortedRows,
  type SortDir,
} from "@/components/ui/sortable";
import { formatCLP } from "@/lib/utils";

type ImportBatch = {
  id: string;
  createdAt: Date;
  origen: string;
  unidades: number;
  periodos: number;
  partidas: number;
  montoTotal: number;
  estado: string;
};

type HistorialImportacionesProps = {
  condominioId: string;
  initialBatches: ImportBatch[];
};

type SortKey = "fecha" | "resumen" | "monto" | "estado";

function compareBatches(a: ImportBatch, b: ImportBatch, key: SortKey, dir: SortDir): number {
  switch (key) {
    case "fecha":
      return compareDate(a.createdAt, b.createdAt, dir);
    case "resumen":
      return compareText(a.origen, b.origen, dir);
    case "monto":
      return compareNumber(a.montoTotal, b.montoTotal, dir);
    case "estado":
      return compareText(a.estado, b.estado, dir);
    default:
      return 0;
  }
}

export function HistorialImportaciones({ condominioId, initialBatches }: HistorialImportacionesProps) {
  const [batches, setBatches] = useState<ImportBatch[]>(initialBatches);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mostrar, setMostrar] = useState(false);
  const { sort, toggle } = useSortState<SortKey>("fecha", "desc");
  const ordenadas = useSortedRows(batches, sort, compareBatches);

  async function handleDeshacer(batchId: string) {
    if (procesandoId) return;
    setProcesandoId(batchId);
    setError(null);
    setConfirmandoId(null);

    try {
      const res = await deshacerImportacion(condominioId, batchId);
      if (res.ok) {
        // Actualizar localmente el estado del batch a ANULADO
        setBatches((prev) =>
          prev.map((b) => (b.id === batchId ? { ...b, estado: "ANULADO" } : b))
        );
      } else {
        setError(res.error ?? "No se pudo deshacer la importación.");
      }
    } catch {
      setError("Ocurrió un error inesperado al intentar deshacer.");
    } finally {
      setProcesandoId(null);
    }
  }

  if (batches.length === 0) {
    return null;
  }

  return (
    <section className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-gray-100 bg-gray-50/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Auditoría</p>
          <h3 className="mt-1 text-lg font-semibold text-gray-900">Historial de importaciones</h3>
          <p className="mt-0.5 text-sm text-gray-500">
            {batches.length} carga{batches.length !== 1 ? "s" : ""} registrada{batches.length !== 1 ? "s" : ""}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMostrar((v) => !v)}
          className="self-start rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 sm:self-auto"
        >
          {mostrar ? "Ocultar historial" : "Ver historial"}
        </button>
      </div>

      {mostrar && (
        <div className="space-y-4 p-4">
          {error && (
            <div className="rounded-lg bg-red-50 p-4 text-sm text-red-800">
              <p className="font-semibold">No se pudo deshacer la importación</p>
              <p className="mt-1">{error}</p>
            </div>
          )}

          <div className="max-h-[24rem] overflow-auto rounded-lg border border-gray-200 bg-white">
            <table className="min-w-[760px] w-full text-left text-sm text-gray-500">
              <thead className="sticky top-0 z-10 bg-gray-50 text-xs uppercase text-gray-700">
                <tr>
                  <SortableTh label="Fecha" active={sort.key === "fecha"} dir={sort.dir} onClick={() => toggle("fecha")} />
                  <SortableTh
                    label="Resumen"
                    active={sort.key === "resumen"}
                    dir={sort.dir}
                    onClick={() => toggle("resumen")}
                  />
                  <SortableTh
                    label="Monto total"
                    active={sort.key === "monto"}
                    dir={sort.dir}
                    onClick={() => toggle("monto")}
                  />
                  <SortableTh
                    label="Estado"
                    active={sort.key === "estado"}
                    dir={sort.dir}
                    onClick={() => toggle("estado")}
                  />
                  <th className="px-4 py-3 text-right font-medium text-gray-500">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {ordenadas.map((batch) => {
                  const isCompletado = batch.estado === "COMPLETADO";
                  const isAnulado = batch.estado === "ANULADO";
                  const isFallido = batch.estado === "FALLIDO";

                  return (
                    <tr key={batch.id} className="hover:bg-gray-50">
                      <td className="whitespace-nowrap px-4 py-4 text-gray-900">
                        <div suppressHydrationWarning>
                          {new Date(batch.createdAt).toLocaleDateString("es-CL", { dateStyle: "medium" })}
                        </div>
                        <div className="text-xs text-gray-400" suppressHydrationWarning>
                          {new Date(batch.createdAt).toLocaleTimeString("es-CL", { timeStyle: "short" })}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="text-gray-900 font-medium">Origen: {batch.origen}</div>
                        <div className="text-xs text-gray-500">
                          {batch.unidades} unidades • {batch.periodos} periodos • {batch.partidas} partidas
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-gray-900 font-medium">
                        {formatCLP(batch.montoTotal)}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            isCompletado
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : isAnulado
                              ? "bg-gray-100 text-gray-800 border border-gray-200"
                              : isFallido
                              ? "bg-rose-50 text-rose-800 border border-rose-200"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {batch.estado}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-right">
                        {isCompletado && (
                          <div className="flex justify-end gap-2">
                            {confirmandoId === batch.id ? (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-amber-700 font-medium">¿Seguro de deshacer?</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeshacer(batch.id)}
                                  disabled={procesandoId === batch.id}
                                  className="rounded bg-rose-600 px-2 py-1 text-xs font-semibold text-white shadow-sm hover:bg-rose-500 disabled:opacity-50"
                                >
                                  Sí, deshacer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmandoId(null)}
                                  className="rounded bg-white px-2 py-1 text-xs font-semibold text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmandoId(batch.id)}
                                disabled={procesandoId !== null}
                                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-sm transition hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 active:bg-rose-100 disabled:opacity-50"
                              >
                                Deshacer
                              </button>
                            )}
                          </div>
                        )}
                        {isAnulado && (
                          <span className="text-xs text-gray-400 italic">Carga revertida</span>
                        )}
                        {isFallido && (
                          <span className="text-xs text-rose-400 italic">Error de carga</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
