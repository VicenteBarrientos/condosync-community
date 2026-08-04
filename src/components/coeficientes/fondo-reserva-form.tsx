"use client";

import { useState } from "react";
import { useActionState } from "react";
import { guardarFondoReserva } from "@/lib/actions/coeficientes";
import { initialFormState } from "@/lib/actions/types";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

type Modo = "SIN" | "PORCENTAJE" | "MONTO_FIJO";

export function FondoReservaForm({
  condominioId,
  modoInicial,
  porcentajeInicial,
  esquemaInicial,
  tasaMoraInicial,
  esquemasMontoFijo,
}: {
  condominioId: string;
  modoInicial: Modo;
  /** % humano (ej: "10") si modo PORCENTAJE. */
  porcentajeInicial: string;
  esquemaInicial: string;
  /** % humano (ej: "1,03"). */
  tasaMoraInicial: string;
  esquemasMontoFijo: { id: string; nombre: string }[];
}) {
  const [state, formAction, pending] = useActionState(guardarFondoReserva, initialFormState);
  const [modo, setModo] = useState<Modo>(modoInicial);

  return (
    <Card>
      <CardBody>
        <h3 className="mb-1 text-base font-semibold text-gray-900">Fondo de reserva e interés por mora</h3>
        <p className="mb-4 text-xs text-gray-400">
          El fondo se suma a la cuota de cada unidad. El interés corre sobre el saldo vencido
          que se arrastra al mes siguiente.
        </p>

        <form action={formAction} className="space-y-4">
          <input type="hidden" name="condominioId" value={condominioId} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Fondo de reserva"
              name="modo"
              value={modo}
              onChange={(e) => setModo(e.target.value as Modo)}
            >
              <option value="SIN">Sin fondo de reserva</option>
              <option value="PORCENTAJE">% de la cuota base</option>
              <option value="MONTO_FIJO">Monto fijo por unidad</option>
            </Select>

            {modo === "PORCENTAJE" && (
              <Input
                label="% del fondo"
                name="fondoPorcentaje"
                type="number"
                step="0.01"
                min={0.01}
                max={100}
                defaultValue={porcentajeInicial}
                placeholder="Ej: 10"
                required
              />
            )}

            {modo === "MONTO_FIJO" && (
              <Select label="Esquema con los montos" name="fondoEsquemaId" defaultValue={esquemaInicial} required>
                <option value="">Selecciona un esquema…</option>
                {esquemasMontoFijo.map((e) => (
                  <option key={e.id} value={e.id}>{e.nombre}</option>
                ))}
              </Select>
            )}
          </div>

          {modo === "MONTO_FIJO" && esquemasMontoFijo.length === 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
              Primero crea un esquema de tipo &quot;Monto fijo (CLP) por unidad&quot; con lo que aporta cada unidad
              (ej: $15.000), y luego selecciónalo aquí.
            </p>
          )}

          <div className="max-w-xs">
            <Input
              label="Interés por mora mensual (%)"
              name="tasaMora"
              type="number"
              step="0.01"
              min={0}
              max={100}
              defaultValue={tasaMoraInicial}
              hint="El estándar en las planillas chilenas es 1,03% mensual."
            />
          </div>

          <div className="flex items-center gap-3">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Guardando…" : "Guardar configuración"}
            </Button>
            {state.ok && !pending && <span className="text-sm text-green-600">Guardado ✓</span>}
          </div>

          {state.error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
              {state.error}
            </p>
          )}
        </form>
      </CardBody>
    </Card>
  );
}
