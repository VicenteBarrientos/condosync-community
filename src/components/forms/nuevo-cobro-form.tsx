"use client";

import { useState } from "react";
import { useActionState } from "react";
import type { CategoriaPartida } from "@prisma/client";
import { crearGastoComun } from "@/lib/actions/cobros";
import { initialFormState } from "@/lib/actions/types";
import {
  PartidasEditor,
  filaNueva,
  filasDesdePartidas,
  partidasJson,
  type EsquemaOpcion,
  type FilaPartida,
} from "./partidas-editor";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { nombreMes } from "@/lib/utils";

type PartidaAnterior = {
  categoria: CategoriaPartida;
  descripcion: string;
  monto: number;
  esquemaId: string | null;
};

type PlantillaAnterior = { mes: number; anio: number; partidas: PartidaAnterior[] } | null;

/** Ítems que casi todo edificio tiene mes a mes — punto de partida en vez de la hoja en blanco. */
const PLANTILLA_ESTANDAR: PartidaAnterior[] = [
  { categoria: "ADMINISTRACION", descripcion: "Sueldo administrador", monto: 0, esquemaId: null },
  { categoria: "ADMINISTRACION", descripcion: "Sueldo conserje", monto: 0, esquemaId: null },
  { categoria: "CONSUMO", descripcion: "Luz (áreas comunes)", monto: 0, esquemaId: null },
  { categoria: "CONSUMO", descripcion: "Agua", monto: 0, esquemaId: null },
  { categoria: "CONSERVACION", descripcion: "Aseo", monto: 0, esquemaId: null },
  { categoria: "CONSERVACION", descripcion: "Mantención ascensor", monto: 0, esquemaId: null },
];

export function NuevoCobroForm({
  condominioId,
  unidadCount,
  esquemas,
  advertencia,
  plantillaAnterior = null,
  mesDefault,
  anioDefault,
}: {
  condominioId: string;
  unidadCount: number;
  esquemas: EsquemaOpcion[];
  advertencia: string | null;
  plantillaAnterior?: PlantillaAnterior;
  mesDefault?: number;
  anioDefault?: number;
}) {
  const [state, formAction, pending] = useActionState(crearGastoComun, initialFormState);
  const [filas, setFilas] = useState<FilaPartida[]>([filaNueva()]);
  const ahora = new Date();
  const mesActual = mesDefault ?? ahora.getMonth() + 1;
  const anioActual = anioDefault ?? ahora.getFullYear();

  return (
    <Card className="mx-auto max-w-2xl">
      <CardBody>
        <form action={formAction} className="space-y-5">
          <input type="hidden" name="condominioId" value={condominioId} />
          <input type="hidden" name="partidasJson" value={partidasJson(filas)} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Mes" name="mes" defaultValue={String(mesActual)}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>{nombreMes(m)}</option>
              ))}
            </Select>
            <Input label="Año" name="anio" type="number" required defaultValue={anioActual} min={2020} max={2100} />
          </div>

          <div className="flex flex-wrap gap-2">
            {plantillaAnterior && (
              <button
                type="button"
                onClick={() => setFilas(filasDesdePartidas(plantillaAnterior.partidas))}
                className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 transition hover:bg-blue-100"
              >
                ⧉ Copiar partidas de {nombreMes(plantillaAnterior.mes)} {plantillaAnterior.anio}
              </button>
            )}
            <button
              type="button"
              onClick={() => setFilas(filasDesdePartidas(PLANTILLA_ESTANDAR))}
              className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700 transition hover:bg-gray-200"
            >
              ⊞ Usar plantilla estándar
            </button>
          </div>

          <PartidasEditor filas={filas} onChange={setFilas} esquemas={esquemas} unidadCount={unidadCount} />

          <Input label="Fecha de vencimiento" name="fechaVencimiento" type="date" hint="Opcional. Sirve para marcar morosos y calcular el interés del mes siguiente." />

          <Input label="Descripción" name="descripcion" placeholder="Opcional. Ej: Incluye mantención ascensor" />

          {advertencia && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700" aria-live="polite">
              ⚠ {advertencia}
            </p>
          )}

          {state.error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
              {state.error}
            </p>
          )}

          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Calculando cuotas…" : "Crear cobro del mes"}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
