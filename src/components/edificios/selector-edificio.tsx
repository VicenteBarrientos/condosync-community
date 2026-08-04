"use client";

import Link from "next/link";
import { eliminarCondominio } from "@/lib/actions/condominios";
import { cn } from "@/lib/utils";

export type EdificioOpcion = {
  id: string;
  nombre: string;
  comuna?: string | null;
  unidades?: number;
};

/**
 * Lista expandible para cambiar de edificio sin pasar por un listado intermedio.
 * Incluye X para eliminar con confirmación.
 */
export function SelectorEdificio({
  edificios,
  edificioActualId,
}: {
  edificios: EdificioOpcion[];
  edificioActualId: string;
}) {
  return (
    <details className="group relative w-full shrink-0 sm:w-60">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-800 shadow-sm transition hover:border-blue-300 hover:bg-blue-50/40 [&::-webkit-details-marker]:hidden">
        <span>Seleccionar edificio</span>
        <span className="text-xs text-gray-400 transition group-open:rotate-180" aria-hidden>
          ▼
        </span>
      </summary>
      <div
        className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-gray-200 bg-white p-1.5 shadow-lg sm:left-auto sm:right-0 sm:min-w-[18rem]"
        role="listbox"
        aria-label="Edificios"
      >
        {edificios.map((e) => {
          const activo = e.id === edificioActualId;
          return (
            <div
              key={e.id}
              className={cn(
                "flex items-stretch gap-0.5 rounded-md",
                activo ? "bg-blue-50 ring-1 ring-blue-200" : "hover:bg-gray-50"
              )}
            >
              <Link
                href={`/edificios/${e.id}`}
                role="option"
                aria-selected={activo}
                className={cn(
                  "min-w-0 flex-1 px-2.5 py-2 text-sm transition",
                  activo ? "font-semibold text-blue-700" : "text-gray-800"
                )}
              >
                <span className="block truncate">{e.nombre}</span>
                {(e.comuna || e.unidades != null) && (
                  <span
                    className={cn(
                      "mt-0.5 block text-[11px] font-normal",
                      activo ? "text-blue-500" : "text-gray-400"
                    )}
                  >
                    {[e.comuna, e.unidades != null ? `${e.unidades} unid.` : null].filter(Boolean).join(" · ")}
                  </span>
                )}
              </Link>
              <form
                action={eliminarCondominio}
                className="flex shrink-0 items-center pr-1"
                onSubmit={(ev) => {
                  if (
                    !window.confirm(
                      `¿Eliminar «${e.nombre}»? Se borrarán unidades, cobros e historial. Esta acción no se puede deshacer.`
                    )
                  ) {
                    ev.preventDefault();
                  }
                }}
              >
                <input type="hidden" name="id" value={e.id} />
                <button
                  type="submit"
                  title={`Eliminar ${e.nombre}`}
                  aria-label={`Eliminar ${e.nombre}`}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-base font-medium text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                  onClick={(ev) => ev.stopPropagation()}
                >
                  ×
                </button>
              </form>
            </div>
          );
        })}

        <div className="mt-1 border-t border-gray-100 pt-1.5">
          <Link
            href="/edificios/nuevo"
            className="flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-2.5 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            + Crear edificio
          </Link>
        </div>
      </div>
    </details>
  );
}
