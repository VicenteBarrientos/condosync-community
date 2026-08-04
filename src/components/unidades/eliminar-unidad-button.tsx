"use client";

import { useActionState, useEffect } from "react";
import { eliminarUnidad } from "@/lib/actions/unidades";
import { initialFormState } from "@/lib/actions/types";

export function EliminarUnidadButton({
  unidadId,
  unidadNumero,
  onError,
  iconOnly = false,
}: {
  unidadId: string;
  unidadNumero: string;
  onError: (msg: string) => void;
  iconOnly?: boolean;
}) {
  const [state, formAction, pending] = useActionState(eliminarUnidad, initialFormState);

  useEffect(() => {
    if (state.error) onError(state.error);
  }, [state.error, onError]);

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm("¿Eliminar esta unidad? Esta acción no se puede deshacer.")) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="unidadId" value={unidadId} />
      <button
        type="submit"
        disabled={pending}
        className={iconOnly
          ? "inline-flex rounded-md p-2 text-red-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
          : "text-xs font-medium text-red-500 transition hover:text-red-700 disabled:opacity-50"}
        title={`Eliminar unidad ${unidadNumero}`}
        aria-label={`Eliminar unidad ${unidadNumero}`}
      >
        {pending ? (
          <span className="h-4 w-4 animate-pulse text-center text-xs" aria-hidden>…</span>
        ) : iconOnly ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4 w-4" aria-hidden>
            <path d="m7 7 10 10M17 7 7 17" />
          </svg>
        ) : (
          "Eliminar"
        )}
      </button>
    </form>
  );
}
