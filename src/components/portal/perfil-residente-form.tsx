"use client";

import { useActionState } from "react";
import { actualizarPerfilResidente } from "@/lib/actions/portal-perfil";
import { initialFormState } from "@/lib/actions/types";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function PerfilResidenteForm({
  nombre,
  telefono,
  email,
}: {
  nombre: string;
  telefono: string;
  email: string | null;
}) {
  const [state, formAction, pending] = useActionState(actualizarPerfilResidente, initialFormState);

  return (
    <Card className="mx-auto max-w-md">
      <CardBody>
        <form action={formAction} className="space-y-4">
          <Input label="Nombre" name="nombre" required defaultValue={nombre} maxLength={100} />
          <Input label="Teléfono" name="telefono" defaultValue={telefono} placeholder="+56912345678" />
          <div>
            <p className="mb-1 block text-sm font-medium text-gray-700">Email</p>
            <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500">
              {email ?? "Sin email"}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              ¿Necesitas cambiar tu email? Pídeselo a tu administrador.
            </p>
          </div>

          {state.error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
              {state.error}
            </p>
          )}
          {state.ok && !pending && <p className="text-sm text-green-600">Guardado ✓</p>}

          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Guardando…" : "Guardar cambios"}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
