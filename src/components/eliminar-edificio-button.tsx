"use client";

import { eliminarCondominio } from "@/lib/actions/condominios";

export function EliminarEdificioButton({ condominioId }: { condominioId: string }) {
  return (
    <form
      action={eliminarCondominio}
      onSubmit={(e) => {
        if (
          !window.confirm(
            "¿Eliminar este edificio? Se borrarán sus unidades, cobros e historial. Esta acción no se puede deshacer."
          )
        ) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={condominioId} />
      <button
        type="submit"
        className="text-sm font-medium text-red-600 transition hover:text-red-700"
      >
        Eliminar edificio
      </button>
    </form>
  );
}
