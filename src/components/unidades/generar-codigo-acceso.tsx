"use client";

import { useActionState, useState } from "react";
import { generarCodigoAccesoResidente } from "@/lib/actions/unidades";
import { initialCodigoAccesoState } from "@/lib/actions/types";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";

/**
 * Genera un código de invitación de un solo uso para que el residente cree su propia
 * contraseña en /portal/login/password — sin depender de que le llegue un email.
 */
export function GenerarCodigoAcceso({ residenteId, residenteNombre }: { residenteId: string; residenteNombre: string }) {
  const [state, action, pending] = useActionState(generarCodigoAccesoResidente, initialCodigoAccesoState);
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    if (!state.codigo) return;
    await navigator.clipboard.writeText(state.codigo);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <Card>
      <CardBody className="p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Acceso sin correo</p>
        <p className="mt-1 text-sm text-gray-600">
          Generá un código para que {residenteNombre} cree su propia contraseña en el portal, sin depender de que
          le llegue un email.
        </p>

        {state.codigo ? (
          <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3">
            <p className="font-mono text-lg font-bold tracking-wide text-blue-900">{state.codigo}</p>
            <p className="mt-1 text-xs text-blue-700">
              Válido hasta {state.expira ? new Date(state.expira).toLocaleDateString("es-CL") : ""}. Compartíselo por
              WhatsApp, impreso o como prefieras, junto con su email — lo usa una sola vez en el portal.
            </p>
            <Button type="button" size="sm" variant="secondary" className="mt-2" onClick={copiar}>
              {copiado ? "Copiado ✓" : "Copiar código"}
            </Button>
          </div>
        ) : (
          <form action={action} className="mt-3">
            <input type="hidden" name="residenteId" value={residenteId} />
            {state.error && <p className="mb-2 text-sm text-red-600">{state.error}</p>}
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Generando…" : "Generar código de acceso"}
            </Button>
          </form>
        )}
      </CardBody>
    </Card>
  );
}
