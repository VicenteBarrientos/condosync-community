"use client";

import { useState } from "react";
import { useActionState } from "react";
import { actualizarSolicitudAdmin } from "@/lib/actions/solicitudes";
import { initialFormState } from "@/lib/actions/types";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

/** Form inline del admin para cambiar estado y responder una solicitud. */
export function GestionarSolicitud({
  solicitudId,
  estadoActual,
  respuestaActual,
}: {
  solicitudId: string;
  estadoActual: "ABIERTA" | "EN_PROCESO" | "RESUELTA";
  respuestaActual: string | null;
}) {
  const [state, formAction, pending] = useActionState(actualizarSolicitudAdmin, initialFormState);
  const [abierto, setAbierto] = useState(false);

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="text-xs font-medium text-blue-600 transition hover:text-blue-700"
      >
        {respuestaActual ? "Editar respuesta / estado" : "Responder / cambiar estado"}
      </button>
    );
  }

  return (
    <form action={formAction} className="mt-2 space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
      <input type="hidden" name="solicitudId" value={solicitudId} />
      <div className="max-w-xs">
        <Select label="Estado" name="estado" defaultValue={estadoActual}>
          <option value="ABIERTA">Abierta</option>
          <option value="EN_PROCESO">En proceso</option>
          <option value="RESUELTA">Resuelta</option>
        </Select>
      </div>
      <Textarea
        label="Respuesta al residente (opcional)"
        name="respuesta"
        rows={2}
        maxLength={4000}
        defaultValue={respuestaActual ?? ""}
        placeholder="Ej: Ya coordinamos con el electricista para el jueves."
      />
      {state.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
          {state.error}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Guardando…" : "Guardar"}
        </Button>
        <button type="button" onClick={() => setAbierto(false)} className="text-xs text-gray-400 hover:text-gray-600">
          Cerrar
        </button>
        {state.ok && !pending && <span className="text-xs text-green-600">Guardado ✓</span>}
      </div>
    </form>
  );
}
