"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  SortableTh,
  compareText,
  useSortState,
  useSortedRows,
  type SortDir,
} from "@/components/ui/sortable";
import { UnidadForm, type UnidadPlana } from "./unidad-form";
import { EliminarUnidadButton } from "./eliminar-unidad-button";
import { ImportarExcel } from "./importar-excel";

type SortKey = "unidad" | "residente" | "telefono" | "mail";

function compareUnidades(a: UnidadPlana, b: UnidadPlana, key: SortKey, dir: SortDir): number {
  switch (key) {
    case "unidad":
      return compareText(a.numero, b.numero, dir);
    case "residente":
      return compareText(a.residente?.nombre ?? "zzz", b.residente?.nombre ?? "zzz", dir);
    case "telefono":
      return compareText(a.residente?.telefono ?? "", b.residente?.telefono ?? "", dir);
    case "mail":
      return compareText(a.residente?.email ?? "", b.residente?.email ?? "", dir);
    default:
      return 0;
  }
}

export function GestionUnidades({
  condominioId,
  unidades,
}: {
  condominioId: string;
  unidades: UnidadPlana[];
}) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mostrarLista, setMostrarLista] = useState(() => unidades.length <= 8);
  const { sort, toggle } = useSortState<SortKey>("unidad", "asc");
  const ordenadas = useSortedRows(unidades, sort, compareUnidades);

  const cerrar = useCallback(() => {
    setAdding(false);
    setEditingId(null);
  }, []);

  return (
    <section className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-gray-100 bg-gray-50/70 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Base del edificio</p>
          <h2 className="mt-1 text-lg font-bold text-gray-900">Unidades y residentes</h2>
          <p className="mt-0.5 text-sm text-gray-500">
            {unidades.length} unidad{unidades.length !== 1 ? "es" : ""} registrada{unidades.length !== 1 ? "s" : ""}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMostrarLista((v) => !v)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
          >
            {mostrarLista ? "Ocultar lista" : "Ver lista"}
          </button>
          {!adding && (
            <Button size="sm" onClick={() => { setEditingId(null); setAdding(true); setMostrarLista(true); }}>
              + Agregar unidad
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-4 p-4">
        <ImportarExcel condominioId={condominioId} />

        {errorMsg && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
            {errorMsg}
          </p>
        )}

        {adding && (
          <div>
            <UnidadForm condominioId={condominioId} onDone={cerrar} onCancel={cerrar} />
          </div>
        )}

        {unidades.length === 0 && !adding ? (
          <EmptyState
            icon="🚪"
            title="Aún no hay unidades"
            description="Agrega los departamentos o casas del edificio con sus residentes."
            action={<Button size="sm" onClick={() => { setAdding(true); setMostrarLista(true); }}>+ Agregar primera unidad</Button>}
          />
        ) : unidades.length > 0 && mostrarLista ? (
          <div className="max-h-[28rem] overflow-auto rounded-lg border border-gray-200 bg-white">
            <table className="min-w-[760px] w-full text-sm">
              <thead className="sticky top-0 z-10 border-b border-gray-100 bg-gray-50 text-left">
                <tr>
                  <SortableTh label="Unidad" active={sort.key === "unidad"} dir={sort.dir} onClick={() => toggle("unidad")} />
                  <SortableTh
                    label="Residente"
                    active={sort.key === "residente"}
                    dir={sort.dir}
                    onClick={() => toggle("residente")}
                  />
                  <SortableTh
                    label="Teléfono"
                    active={sort.key === "telefono"}
                    dir={sort.dir}
                    onClick={() => toggle("telefono")}
                  />
                  <SortableTh label="Mail" active={sort.key === "mail"} dir={sort.dir} onClick={() => toggle("mail")} />
                  <th className="px-4 py-3 text-right font-medium text-gray-500">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {ordenadas.map((u) =>
                  editingId === u.id ? (
                    <tr key={u.id}>
                      <td colSpan={5} className="p-3">
                        <UnidadForm condominioId={condominioId} unidad={u} onDone={cerrar} onCancel={cerrar} />
                      </td>
                    </tr>
                  ) : (
                    <tr key={u.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium text-gray-900">
                        {u.numero}
                        {u.piso != null && <span className="ml-2 text-xs text-gray-400">Piso {u.piso}</span>}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {u.residente?.nombre ?? <span className="italic text-gray-300">Sin residente</span>}
                      </td>
                      <td className="px-4 py-3 text-gray-500">{u.residente?.telefono ?? "—"}</td>
                      <td className="px-4 py-3 text-gray-500">{u.residente?.email ?? "—"}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-3">
                          <Link
                            href={`/edificios/${condominioId}/unidades/${u.id}`}
                            className="text-xs font-medium text-gray-500 transition hover:text-blue-600"
                            prefetch={false}
                          >
                            Historial
                          </Link>
                          <button
                            onClick={() => { setAdding(false); setEditingId(u.id); setMostrarLista(true); }}
                            className="text-xs font-medium text-blue-600 transition hover:text-blue-800"
                          >
                            Editar
                          </button>
                          <EliminarUnidadButton unidadId={u.id} unidadNumero={u.numero} onError={setErrorMsg} />
                        </div>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
              <tfoot className="sticky bottom-0 border-t border-gray-200 bg-gray-50 text-sm font-semibold text-gray-700">
                <tr>
                  <td className="px-4 py-2" colSpan={5}>
                    {unidades.length} unidad{unidades.length !== 1 ? "es" : ""} ·{" "}
                    {unidades.filter((u) => u.residente).length} con residente
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : unidades.length > 0 ? (
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-500">
            Lista contraída. Hay {unidades.length} unidad{unidades.length !== 1 ? "es" : ""}; ábrela para editar residentes o revisar historial.
          </div>
        ) : null}
      </div>
    </section>
  );
}
