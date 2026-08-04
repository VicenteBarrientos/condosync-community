"use client";

import { useActionState, useRef, useState } from "react";
import { importarUnidadesExcel } from "@/lib/actions/unidades";
import { initialImportState } from "@/lib/actions/types";
import { Button } from "@/components/ui/button";

export function ImportarExcel({ condominioId }: { condominioId: string }) {
  const [state, formAction, pending] = useActionState(importarUnidadesExcel, initialImportState);
  const [abierto, setAbierto] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={`/edificios/${condominioId}/unidades/exportar`}
        className="text-xs font-medium text-gray-500 transition hover:text-blue-600"
      >
        ⬇ Descargar Excel
      </a>
      <span className="text-gray-200">·</span>
      {!abierto ? (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="text-xs font-medium text-gray-500 transition hover:text-blue-600"
        >
          ⬆ Subir Excel
        </button>
      ) : (
        <form
          ref={formRef}
          action={formAction}
          className="flex flex-wrap items-center gap-2"
          onSubmit={() => {
            /* el resultado se muestra abajo con state; el form no se limpia hasta reintentar */
          }}
        >
          <input type="hidden" name="condominioId" value={condominioId} />
          <input
            type="file"
            name="archivo"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            required
            className="max-w-[10rem] text-xs text-gray-500 file:mr-2 file:rounded-md file:border-0 file:bg-blue-50 file:px-2 file:py-1 file:text-xs file:font-medium file:text-blue-700"
          />
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Subiendo…" : "Cargar"}
          </Button>
          <button
            type="button"
            onClick={() => setAbierto(false)}
            className="text-xs text-gray-400 hover:text-gray-600"
          >
            Cancelar
          </button>
        </form>
      )}

      {(state.error || state.ok) && (
        <div className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs">
          {state.error && <p className="text-red-600">{state.error}</p>}
          {state.ok && (
            <p className="text-green-700">
              ✓ {state.creados ?? 0} unidad(es) nueva(s), {state.actualizados ?? 0} actualizada(s).
            </p>
          )}
          {state.erroresFilas && state.erroresFilas.length > 0 && (
            <details className="mt-1">
              <summary className="cursor-pointer text-amber-700">
                {state.erroresFilas.length} fila(s) con errores (no se cargaron)
              </summary>
              <ul className="mt-1 list-disc pl-4 text-gray-500">
                {state.erroresFilas.map((e, i) => (
                  <li key={i}>Fila {e.fila}: {e.error}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
