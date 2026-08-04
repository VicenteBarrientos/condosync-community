"use client";

import { eliminarGastoComun } from "@/lib/actions/cobros";

export function EliminarGastoButton({ gastoId }: { gastoId: string }) {
  return (
    <form
      action={eliminarGastoComun}
      onSubmit={(e) => {
        if (!window.confirm("¿Eliminar este cobro mensual y todos sus registros de pago?")) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="gastoId" value={gastoId} />
      <button type="submit" className="text-sm font-medium text-red-600 transition hover:text-red-700">
        Eliminar este cobro
      </button>
    </form>
  );
}
