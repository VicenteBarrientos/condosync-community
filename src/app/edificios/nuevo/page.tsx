"use client";

import { useActionState } from "react";
import { crearCondominio } from "@/lib/actions/condominios";
import { initialFormState } from "@/lib/actions/types";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

const REGIONES = [
  "Arica y Parinacota", "Tarapacá", "Antofagasta", "Atacama", "Coquimbo",
  "Valparaíso", "Metropolitana", "O'Higgins", "Maule", "Ñuble", "Biobío",
  "La Araucanía", "Los Ríos", "Los Lagos", "Aysén", "Magallanes",
];

export default function NuevoEdificioPage() {
  const [state, formAction, pending] = useActionState(crearCondominio, initialFormState);

  return (
    <>
      <PageHeader title="Nuevo edificio" backHref="/edificios" backLabel="Volver al dashboard" />

      <Card className="mx-auto max-w-lg">
        <CardBody>
          <form action={formAction} className="space-y-4">
            <Input label="Nombre del edificio" name="nombre" required placeholder="Ej: Edificio Los Robles" />
            <Input label="Dirección" name="direccion" required placeholder="Ej: Av. Rahue 1234" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="Comuna" name="comuna" required placeholder="Ej: Osorno" />
              <Select label="Región" name="region" defaultValue="Los Lagos">
                {REGIONES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </Select>
            </div>

            {state.error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
                {state.error}
              </p>
            )}

            <Button type="submit" disabled={pending} className="w-full">
              {pending ? "Guardando…" : "Crear edificio"}
            </Button>
          </form>
        </CardBody>
      </Card>
    </>
  );
}
