"use client";

import { useEffect, useRef } from "react";
import { useActionState } from "react";
import { crearEspacio } from "@/lib/actions/reservas";
import { initialFormState } from "@/lib/actions/types";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function NuevoEspacioForm({ condominioId }: { condominioId: string }) {
  const [state, formAction, pending] = useActionState(crearEspacio, initialFormState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  return (
    <Card>
      <CardBody>
        <h3 className="mb-1 text-base font-semibold text-gray-900">Nuevo espacio común</h3>
        <p className="mb-4 text-xs text-gray-400">
          Quincho, sala multiuso, estacionamiento de visitas… los residentes podrán pedir reservas desde su portal.
        </p>
        <form ref={formRef} action={formAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="condominioId" value={condominioId} />
          <div className="flex-1">
            <Input label="Nombre" name="nombre" required maxLength={60} placeholder="Ej: Quincho" />
          </div>
          <div className="flex-1">
            <Input label="Descripción (opcional)" name="descripcion" maxLength={200} placeholder="Ej: Capacidad 20 personas" />
          </div>
          <Button type="submit" disabled={pending} className="shrink-0">
            {pending ? "Creando…" : "Crear espacio"}
          </Button>
        </form>
        {state.error && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
            {state.error}
          </p>
        )}
      </CardBody>
    </Card>
  );
}
