"use client";

import { useEffect, useRef } from "react";
import { useActionState } from "react";
import { crearMulta } from "@/lib/actions/multas";
import { initialFormState } from "@/lib/actions/types";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

type UnidadOpcion = { id: string; numero: string; residenteNombre: string | null };

export function NuevaMultaForm({ unidades }: { unidades: UnidadOpcion[] }) {
  const [state, formAction, pending] = useActionState(crearMulta, initialFormState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  return (
    <Card>
      <CardBody>
        <h3 className="mb-1 text-base font-semibold text-gray-900">Nueva multa</h3>
        <p className="mb-4 text-xs text-gray-400">
          Queda registrada como pendiente y se cargará automáticamente en el próximo gasto común de la unidad.
        </p>
        <form ref={formRef} action={formAction} className="grid grid-cols-1 gap-3 sm:grid-cols-[10rem_1fr_9rem_auto] sm:items-end">
          <Select label="Unidad" name="unidadId" required defaultValue="">
            <option value="" disabled>Elegir…</option>
            {unidades.map((u) => (
              <option key={u.id} value={u.id}>
                {u.numero}{u.residenteNombre ? ` — ${u.residenteNombre}` : ""}
              </option>
            ))}
          </Select>
          <Input label="Motivo" name="motivo" required maxLength={200} placeholder="Ej: Ruidos molestos reiterados (art. 12 reglamento)" />
          <Input label="Monto (CLP)" name="monto" type="number" required min={1} placeholder="Ej: 30000" />
          <Button type="submit" disabled={pending}>
            {pending ? "Creando…" : "Multar"}
          </Button>
        </form>
        {state.error && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
            {state.error}
          </p>
        )}
        {state.ok && !pending && (
          <p className="mt-3 text-sm text-green-600">✓ Multa registrada — se incluirá en el próximo cobro mensual.</p>
        )}
      </CardBody>
    </Card>
  );
}
