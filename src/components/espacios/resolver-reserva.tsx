"use client";

import { useState } from "react";
import { useActionState } from "react";
import { resolverReserva } from "@/lib/actions/reservas";
import { initialFormState } from "@/lib/actions/types";
import { Button } from "@/components/ui/button";

/** Botones aprobar/rechazar de una reserva, con comentario opcional.
 *  soloRechazo: para reservas ya aprobadas (solo se puede revertir a rechazada). */
export function ResolverReserva({ reservaId, soloRechazo = false }: { reservaId: string; soloRechazo?: boolean }) {
  const [state, formAction, pending] = useActionState(resolverReserva, initialFormState);
  const [decision, setDecision] = useState<"APROBADA" | "RECHAZADA" | null>(null);

  if (!decision) {
    return (
      <div className="flex items-center gap-2">
        {!soloRechazo && (
          <button
            type="button"
            onClick={() => setDecision("APROBADA")}
            className="rounded-lg bg-green-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-green-700"
          >
            Aprobar
          </button>
        )}
        <button
          type="button"
          onClick={() => setDecision("RECHAZADA")}
          className={
            soloRechazo
              ? "text-xs text-gray-400 transition hover:text-red-600"
              : "rounded-lg bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 transition hover:bg-red-100"
          }
        >
          {soloRechazo ? "Cancelar reserva" : "Rechazar"}
        </button>
        {state.error && <span className="text-xs text-red-600">{state.error}</span>}
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="reservaId" value={reservaId} />
      <input type="hidden" name="decision" value={decision} />
      <input
        name="respuesta"
        maxLength={300}
        placeholder={decision === "APROBADA" ? "Comentario (opcional)" : "Motivo (opcional)"}
        className="w-48 rounded-lg border border-gray-300 px-2 py-1 text-xs outline-none focus:border-blue-400"
      />
      <Button type="submit" size="sm" disabled={pending} className={decision === "RECHAZADA" ? "bg-red-600 hover:bg-red-700" : "bg-green-600 hover:bg-green-700"}>
        {pending ? "Guardando…" : decision === "APROBADA" ? "Confirmar aprobación" : "Confirmar rechazo"}
      </Button>
      <button type="button" onClick={() => setDecision(null)} className="text-xs text-gray-400 hover:text-gray-600">
        Volver
      </button>
      {state.error && <span className="w-full text-xs text-red-600">{state.error}</span>}
    </form>
  );
}
