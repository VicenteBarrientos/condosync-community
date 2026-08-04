"use client";

import { useActionState } from "react";
import { crearEsquema } from "@/lib/actions/coeficientes";
import { initialFormState } from "@/lib/actions/types";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

export function NuevoEsquemaForm({ condominioId }: { condominioId: string }) {
  const [state, formAction, pending] = useActionState(crearEsquema, initialFormState);

  return (
    <Card>
      <CardBody>
        <h3 className="mb-1 text-base font-semibold text-gray-900">Nuevo esquema de reparto</h3>
        <p className="mb-4 text-xs text-gray-400">
          Para gastos que se reparten distinto al coeficiente general — el clásico es el agua,
          o un fondo de reserva de monto fijo por unidad.
        </p>
        <form action={formAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="condominioId" value={condominioId} />
          <div className="flex-1">
            <Input label="Nombre" name="nombre" placeholder="Ej: Agua" required maxLength={50} />
          </div>
          <div className="flex-1">
            <Select label="Cómo se reparte" name="modo" defaultValue="PORCENTAJE">
              <option value="PORCENTAJE">Porcentaje por unidad</option>
              <option value="MONTO_FIJO">Monto fijo (CLP) por unidad</option>
            </Select>
          </div>
          <Button type="submit" disabled={pending} className="shrink-0">
            {pending ? "Creando…" : "Crear esquema"}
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
