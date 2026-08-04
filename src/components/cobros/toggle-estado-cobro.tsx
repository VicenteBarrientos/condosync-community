"use client";

import { useTransition, useState } from "react";
import { toggleCobroEstado } from "@/lib/actions/cobros";
import { cn } from "@/lib/utils";

export function ToggleEstadoCobro({
  cobroId,
  estado,
}: {
  cobroId: string;
  estado: "PAGADO" | "PENDIENTE";
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const pagado = estado === "PAGADO";

  return (
    <div>
      <button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const r = await toggleCobroEstado(cobroId);
            if (!r.ok) setError(r.error ?? "No se pudo actualizar.");
          })
        }
        className={cn(
          "rounded-lg px-2.5 py-1 text-xs font-medium transition disabled:opacity-50",
          pagado
            ? "bg-green-50 text-green-700 hover:bg-green-100"
            : "bg-gray-900 text-white hover:bg-gray-700"
        )}
      >
        {pending ? "…" : pagado ? "Marcar pendiente" : "Marcar pagado"}
      </button>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
