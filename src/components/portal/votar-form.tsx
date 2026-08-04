"use client";

import { useState } from "react";
import { useActionState } from "react";
import { votar } from "@/lib/actions/votaciones";
import { initialFormState } from "@/lib/actions/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function VotarForm({
  votacionId,
  opciones,
  votoActualId,
}: {
  votacionId: string;
  opciones: { id: string; texto: string }[];
  votoActualId: string | null;
}) {
  const [state, formAction, pending] = useActionState(votar, initialFormState);
  const [seleccion, setSeleccion] = useState<string | null>(votoActualId);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="votacionId" value={votacionId} />
      <div className="space-y-1.5">
        {opciones.map((o) => (
          <label
            key={o.id}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition",
              seleccion === o.id ? "border-blue-400 bg-blue-50 text-blue-900" : "border-gray-200 text-gray-700 hover:bg-gray-50"
            )}
          >
            <input
              type="radio"
              name="opcionId"
              value={o.id}
              checked={seleccion === o.id}
              onChange={() => setSeleccion(o.id)}
            />
            {o.texto}
          </label>
        ))}
      </div>

      {state.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
          {state.error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending || !seleccion}>
          {pending ? "Votando…" : votoActualId ? "Cambiar mi voto" : "Votar"}
        </Button>
        {votoActualId && <span className="text-xs text-gray-400">Ya votaste — puedes cambiarlo mientras esté abierta.</span>}
        {state.ok && !pending && <span className="text-sm text-green-600">✓ Voto registrado</span>}
      </div>
    </form>
  );
}
