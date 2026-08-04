"use client";

import { useState } from "react";
import { useActionState } from "react";
import type { CategoriaPartida } from "@prisma/client";
import { actualizarGastoComun } from "@/lib/actions/cobros";
import { initialFormState } from "@/lib/actions/types";
import { PartidasEditor, filasDesdePartidas, partidasJson, type EsquemaOpcion, type FilaPartida } from "./partidas-editor";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { nombreMes } from "@/lib/utils";

type PartidaInicial = {
  categoria: CategoriaPartida;
  descripcion: string;
  monto: number;
  esquemaId: string | null;
};

export function EditarCobroForm({
  gastoId,
  unidadCount,
  esquemas,
  mes,
  anio,
  partidasIniciales,
  fechaVencimientoInicial,
  descripcionInicial,
  hayPagos,
  hayMesPosterior,
}: {
  gastoId: string;
  unidadCount: number;
  esquemas: EsquemaOpcion[];
  mes: number;
  anio: number;
  partidasIniciales: PartidaInicial[];
  fechaVencimientoInicial: string;
  descripcionInicial: string;
  hayPagos: boolean;
  hayMesPosterior: boolean;
}) {
  const [state, formAction, pending] = useActionState(actualizarGastoComun, initialFormState);
  const [filas, setFilas] = useState<FilaPartida[]>(() => filasDesdePartidas(partidasIniciales));
  const bloqueado = hayPagos || hayMesPosterior;

  return (
    <Card className="mx-auto max-w-2xl">
      <CardBody>
        <form action={formAction} className="space-y-5">
          <input type="hidden" name="gastoId" value={gastoId} />
          <input type="hidden" name="partidasJson" value={partidasJson(filas)} />

          <p className="text-sm text-gray-500">
            {nombreMes(mes)} {anio} <span className="text-gray-300">— el mes no se puede cambiar aquí</span>
          </p>

          {bloqueado ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
              {hayPagos
                ? "⚠ Ya hay pagos registrados en este mes, así que los montos por unidad no se pueden editar (nadie debería quedar debiendo un monto distinto al que ya transfirió). Solo puedes corregir la fecha de vencimiento y la descripción. Si necesitas cambiar los montos, marca los pagos como pendientes primero o elimina el cobro y créalo de nuevo."
                : "⚠ Ya existe un mes posterior a este, que calculó su saldo pendiente en base al monto actual. Cambiar los montos aquí lo dejaría desincronizado, así que solo puedes corregir la fecha de vencimiento y la descripción."}
            </p>
          ) : (
            <PartidasEditor filas={filas} onChange={setFilas} esquemas={esquemas} unidadCount={unidadCount} />
          )}

          <Input
            label="Fecha de vencimiento"
            name="fechaVencimiento"
            type="date"
            defaultValue={fechaVencimientoInicial}
            hint="Opcional. Sirve para marcar morosos y calcular el interés del mes siguiente."
          />

          <Input
            label="Descripción"
            name="descripcion"
            defaultValue={descripcionInicial}
            placeholder="Opcional. Ej: Incluye mantención ascensor"
          />

          {state.error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
              {state.error}
            </p>
          )}

          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Guardando…" : "Guardar cambios"}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
