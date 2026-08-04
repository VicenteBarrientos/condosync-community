"use client";

import { anularMulta } from "@/lib/actions/multas";

export function AnularMultaButton({ multaId }: { multaId: string }) {
  return (
    <form
      action={anularMulta}
      onSubmit={(e) => {
        if (!window.confirm("¿Anular esta multa? No se cobrará.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="multaId" value={multaId} />
      <button type="submit" className="text-xs text-gray-400 transition hover:text-red-600">
        Anular
      </button>
    </form>
  );
}
