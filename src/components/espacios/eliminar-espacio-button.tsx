"use client";

import { eliminarEspacio } from "@/lib/actions/reservas";

export function EliminarEspacioButton({ espacioId, nombre }: { espacioId: string; nombre: string }) {
  return (
    <form
      action={eliminarEspacio}
      onSubmit={(e) => {
        if (!window.confirm(`¿Eliminar "${nombre}" y todas sus reservas?`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="espacioId" value={espacioId} />
      <button type="submit" className="text-xs text-gray-400 transition hover:text-red-600">
        Eliminar espacio
      </button>
    </form>
  );
}
