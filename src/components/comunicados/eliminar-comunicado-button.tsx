"use client";

import { eliminarComunicado } from "@/lib/actions/comunicados";

export function EliminarComunicadoButton({ comunicadoId }: { comunicadoId: string }) {
  return (
    <form
      action={eliminarComunicado}
      onSubmit={(e) => {
        if (!window.confirm("¿Eliminar este comunicado del historial?")) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="comunicadoId" value={comunicadoId} />
      <button type="submit" className="text-sm font-medium text-red-600 transition hover:text-red-700">
        Eliminar comunicado
      </button>
    </form>
  );
}
