"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { solicitarReserva } from "@/lib/actions/reservas";
import { initialFormState } from "@/lib/actions/types";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { formatFechaDia } from "@/lib/utils";

export type EspacioOpcion = {
  id: string;
  nombre: string;
  descripcion: string | null;
  /** Fechas ya aprobadas (ISO), para avisar antes de pedir. */
  fechasOcupadas: string[];
};

export function NuevaReservaForm({ espacios }: { espacios: EspacioOpcion[] }) {
  const [state, formAction, pending] = useActionState(solicitarReserva, initialFormState);
  const [espacioId, setEspacioId] = useState(espacios[0]?.id ?? "");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  const espacio = espacios.find((e) => e.id === espacioId);
  // Fecha local del navegador (no UTC: toISOString() corre el día en la tarde-noche chilena).
  const d = new Date();
  const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  return (
    <Card>
      <CardBody>
        <h2 className="mb-1 text-base font-semibold text-gray-900">Reservar un espacio</h2>
        <p className="mb-4 text-xs text-gray-400">
          Tu administrador confirma la reserva — te aparecerá como aprobada o rechazada aquí abajo.
        </p>
        <form ref={formRef} action={formAction} className="space-y-4">
          <Select label="Espacio" name="espacioId" value={espacioId} onChange={(e) => setEspacioId(e.target.value)}>
            {espacios.map((e) => (
              <option key={e.id} value={e.id}>{e.nombre}</option>
            ))}
          </Select>
          {espacio?.descripcion && <p className="-mt-2 text-xs text-gray-400">{espacio.descripcion}</p>}

          <Input label="Fecha" name="fecha" type="date" required min={hoy} />

          {espacio && espacio.fechasOcupadas.length > 0 && (
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
              Días ya reservados de {espacio.nombre}:{" "}
              {espacio.fechasOcupadas.slice(0, 6).map((f) => formatFechaDia(f)).join(" · ")}
              {espacio.fechasOcupadas.length > 6 && ` · +${espacio.fechasOcupadas.length - 6} más`}
            </p>
          )}

          <Input label="Nota (opcional)" name="nota" maxLength={300} placeholder="Ej: Cumpleaños familiar, ~15 personas" />

          {state.error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
              {state.error}
            </p>
          )}
          {state.ok && !pending && (
            <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
              ✓ Solicitud enviada. Te avisaremos cuando el administrador la confirme.
            </p>
          )}

          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Enviando…" : "Pedir reserva"}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
