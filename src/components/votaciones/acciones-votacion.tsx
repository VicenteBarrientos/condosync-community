"use client";

import { cerrarVotacion, eliminarVotacion } from "@/lib/actions/votaciones";

export function CerrarVotacionButton({ votacionId }: { votacionId: string }) {
  return (
    <form
      action={cerrarVotacion}
      onSubmit={(e) => {
        if (!window.confirm("¿Cerrar la votación? Nadie más podrá votar.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="votacionId" value={votacionId} />
      <button type="submit" className="rounded-lg bg-gray-900 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-gray-700">
        Cerrar votación
      </button>
    </form>
  );
}

export function EliminarVotacionButton({ votacionId }: { votacionId: string }) {
  return (
    <form
      action={eliminarVotacion}
      onSubmit={(e) => {
        if (!window.confirm("¿Eliminar esta votación y todos sus votos?")) e.preventDefault();
      }}
    >
      <input type="hidden" name="votacionId" value={votacionId} />
      <button type="submit" className="text-xs text-gray-400 transition hover:text-red-600">
        Eliminar
      </button>
    </form>
  );
}
