"use client";

import { useState } from "react";
import { useActionState } from "react";
import { crearComunicado } from "@/lib/actions/comunicados";
import { initialFormState } from "@/lib/actions/types";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type UnidadOpcion = { id: string; numero: string; piso: number | null; residenteNombre: string | null };

export function NuevoComunicadoForm({
  condominioId,
  unidades,
}: {
  condominioId: string;
  unidades: UnidadOpcion[];
}) {
  const [state, formAction, pending] = useActionState(crearComunicado, initialFormState);
  const [modo, setModo] = useState<"todos" | "seleccion">("todos");
  const [seleccionadas, setSeleccionadas] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setSeleccionadas((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <Card className="mx-auto max-w-2xl">
      <CardBody>
        <form action={formAction} className="space-y-5">
          <input type="hidden" name="condominioId" value={condominioId} />
          <input type="hidden" name="modo" value={modo} />

          <Input label="Título" name="titulo" required maxLength={120} placeholder="Ej: Corte de agua programado" />

          <Textarea
            label="Mensaje"
            name="mensaje"
            required
            rows={5}
            maxLength={4000}
            placeholder="Escribe el comunicado tal como lo leerán los vecinos…"
          />

          <div>
            <p className="mb-2 text-sm font-medium text-gray-700">Destinatarios</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:gap-4">
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="modo-radio"
                  checked={modo === "todos"}
                  onChange={() => setModo("todos")}
                />
                Todos los vecinos ({unidades.length})
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="modo-radio"
                  checked={modo === "seleccion"}
                  onChange={() => setModo("seleccion")}
                />
                Elegir unidades
              </label>
            </div>

            {modo === "seleccion" && (
              <div className="mt-3 max-h-64 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
                {unidades.map((u) => (
                  <label
                    key={u.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-gray-50",
                      seleccionadas.has(u.id) && "bg-blue-50"
                    )}
                  >
                    <input
                      type="checkbox"
                      name="unidadIds"
                      value={u.id}
                      checked={seleccionadas.has(u.id)}
                      onChange={() => toggle(u.id)}
                    />
                    <span className="font-medium text-gray-900">{u.numero}</span>
                    <span className="text-gray-400">
                      {u.residenteNombre ?? <span className="italic">sin residente</span>}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {state.error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
              {state.error}
            </p>
          )}

          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Creando…" : "Crear comunicado"}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
