"use client";

import { useActionState } from "react";
import { actualizarCondominio } from "@/lib/actions/condominios";
import { initialFormState } from "@/lib/actions/types";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

const REGIONES = [
  "Arica y Parinacota", "Tarapacá", "Antofagasta", "Atacama", "Coquimbo",
  "Valparaíso", "Metropolitana", "O'Higgins", "Maule", "Ñuble", "Biobío",
  "La Araucanía", "Los Ríos", "Los Lagos", "Aysén", "Magallanes",
];

const TIPOS_CUENTA = ["Cuenta Corriente", "Cuenta Vista", "Cuenta RUT", "Cuenta de Ahorro"];

export type EdificioEditable = {
  id: string;
  nombre: string;
  direccion: string;
  comuna: string;
  region: string;
  banco: string | null;
  tipoCuenta: string | null;
  numeroCuenta: string | null;
  nombreTitular: string | null;
  rutTitular: string | null;
};

export function EditarEdificioForm({ edificio }: { edificio: EdificioEditable }) {
  const [state, formAction, pending] = useActionState(actualizarCondominio, initialFormState);

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="id" value={edificio.id} />

      <Card>
        <CardBody className="space-y-4">
          <p className="text-sm font-semibold text-gray-900">Datos del edificio</p>
          <Input label="Nombre" name="nombre" required defaultValue={edificio.nombre} />
          <Input label="Dirección" name="direccion" required defaultValue={edificio.direccion} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Comuna" name="comuna" required defaultValue={edificio.comuna} />
            <Select label="Región" name="region" defaultValue={edificio.region}>
              {REGIONES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </Select>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-4">
          <div>
            <p className="text-sm font-semibold text-gray-900">Datos de pago</p>
            <p className="mt-0.5 text-xs text-gray-400">
              Se incluyen en los avisos de cobro para que los residentes sepan dónde transferir.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Banco" name="banco" defaultValue={edificio.banco ?? ""} placeholder="Ej: Banco Estado" />
            <Select label="Tipo de cuenta" name="tipoCuenta" defaultValue={edificio.tipoCuenta ?? ""}>
              <option value="">—</option>
              {TIPOS_CUENTA.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
            <Input label="Número de cuenta" name="numeroCuenta" defaultValue={edificio.numeroCuenta ?? ""} />
            <Input label="RUT del titular" name="rutTitular" defaultValue={edificio.rutTitular ?? ""} placeholder="76.123.456-7" />
          </div>
          <Input label="Nombre del titular" name="nombreTitular" defaultValue={edificio.nombreTitular ?? ""} placeholder="Comunidad Edificio ..." />
        </CardBody>
      </Card>

      {state.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
          {state.error}
        </p>
      )}

      <Button type="submit" disabled={pending}>
        {pending ? "Guardando…" : "Guardar cambios"}
      </Button>
    </form>
  );
}
