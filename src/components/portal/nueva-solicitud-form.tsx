"use client";

import { useEffect, useRef } from "react";
import { useActionState } from "react";
import { crearSolicitudResidente } from "@/lib/actions/solicitudes";
import { initialFormState } from "@/lib/actions/types";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export function NuevaSolicitudForm() {
  const [state, formAction, pending] = useActionState(crearSolicitudResidente, initialFormState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  return (
    <Card>
      <CardBody>
        <h2 className="mb-1 text-base font-semibold text-gray-900">Nueva solicitud</h2>
        <p className="mb-4 text-xs text-gray-400">
          Reporta un problema o pide una reparación. Tu administrador la verá al instante.
        </p>
        <form ref={formRef} action={formAction} className="space-y-4">
          <Input label="Título" name="titulo" required maxLength={120} placeholder="Ej: Luz del pasillo quemada" />
          <Textarea
            label="Detalle"
            name="detalle"
            required
            rows={3}
            maxLength={4000}
            placeholder="Cuéntanos qué pasa y dónde (piso, sector)…"
          />
          {state.error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
              {state.error}
            </p>
          )}
          {state.ok && !pending && (
            <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
              ✓ Solicitud enviada. Puedes seguir su estado aquí abajo.
            </p>
          )}
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Enviando…" : "Enviar solicitud"}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
