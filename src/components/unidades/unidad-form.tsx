"use client";

import { useActionState, useEffect } from "react";
import { crearUnidad, actualizarUnidad } from "@/lib/actions/unidades";
import { initialFormState } from "@/lib/actions/types";
import type { MedioEntrega } from "@prisma/client";
import { MEDIOS_ENTREGA } from "@/lib/medio-entrega";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export type UnidadPlana = {
  id: string;
  numero: string;
  piso: number | null;
  metrosCuadrados: number | null;
  residente: { nombre: string; email: string | null; telefono: string | null; medioEntrega: MedioEntrega } | null;
};

type Props = {
  condominioId: string;
  unidad?: UnidadPlana; // si viene, es edición
  onDone: () => void;
  onCancel: () => void;
};

export function UnidadForm({ condominioId, unidad, onDone, onCancel }: Props) {
  const esEdicion = Boolean(unidad);
  const action = esEdicion ? actualizarUnidad : crearUnidad;
  const [state, formAction, pending] = useActionState(action, initialFormState);

  useEffect(() => {
    if (state.ok) onDone();
  }, [state.ok, onDone]);

  return (
    <form action={formAction} className="space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
      {esEdicion ? (
        <input type="hidden" name="unidadId" value={unidad!.id} />
      ) : (
        <input type="hidden" name="condominioId" value={condominioId} />
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Input label="Unidad" name="numero" required defaultValue={unidad?.numero} placeholder="101 / Casa 3" />
        <Input
          label="Piso"
          name="piso"
          type="number"
          defaultValue={unidad?.piso ?? undefined}
          placeholder="Opcional"
        />
        <Input
          label="m² (opcional)"
          name="metrosCuadrados"
          type="number"
          defaultValue={unidad?.metrosCuadrados ?? undefined}
          placeholder="Opcional"
        />
      </div>

      <div className="border-t border-gray-200 pt-3">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-400">Residente (opcional)</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input label="Nombre" name="residenteNombre" defaultValue={unidad?.residente?.nombre ?? ""} placeholder="Nombre y apellido" />
          <Input label="Email" name="residenteEmail" type="email" defaultValue={unidad?.residente?.email ?? ""} placeholder="persona@example.com" />
          <Input label="Teléfono" name="residenteTelefono" defaultValue={unidad?.residente?.telefono ?? ""} placeholder="+56912345678" />
        </div>
        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-gray-600">Medio de entrega de colilla</label>
          <select
            name="medioEntrega"
            defaultValue={unidad?.residente?.medioEntrega ?? "IMPRESO"}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
          >
            {MEDIOS_ENTREGA.map((m) => (
              <option key={m.valor} value={m.valor}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
          {state.error}
        </p>
      )}

      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Guardando…" : esEdicion ? "Guardar cambios" : "Agregar unidad"}
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={pending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
