"use client";

import { useState } from "react";
import { useActionState } from "react";
import { guardarCoeficientes, eliminarEsquema } from "@/lib/actions/coeficientes";
import { initialFormState } from "@/lib/actions/types";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCLP } from "@/lib/utils";

export type UnidadCoef = { id: string; numero: string; piso: number | null; residente: string | null };

export function EsquemaEditor({
  esquema,
  unidades,
  valores,
  esFondoReserva,
}: {
  esquema: { id: string; nombre: string; modo: "PORCENTAJE" | "MONTO_FIJO"; esDefault: boolean };
  unidades: UnidadCoef[];
  /** unidadId → valor inicial en formato humano (% con decimales o CLP). */
  valores: Record<string, string>;
  esFondoReserva: boolean;
}) {
  const [state, formAction, pending] = useActionState(guardarCoeficientes, initialFormState);
  const [textos, setTextos] = useState<Record<string, string>>(() => ({ ...valores }));

  const esPorcentaje = esquema.modo === "PORCENTAJE";
  const suma = unidades.reduce((s, u) => {
    const n = Number.parseFloat((textos[u.id] ?? "").replace(",", "."));
    return s + (Number.isFinite(n) ? n : 0);
  }, 0);
  const cuadra = !esPorcentaje || Math.abs(suma - 100) <= 0.01;

  return (
    <Card>
      <CardBody>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold text-gray-900">{esquema.nombre}</h3>
          <Badge tono={esPorcentaje ? "azul" : "gris"}>
            {esPorcentaje ? "% por unidad" : "CLP fijo por unidad"}
          </Badge>
          {esquema.esDefault && <Badge tono="verde">Default</Badge>}
          {esFondoReserva && <Badge tono="amarillo">Fondo de reserva</Badge>}
        </div>

        <form action={formAction}>
          <input type="hidden" name="esquemaId" value={esquema.id} />

          <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
            {unidades.map((u) => (
              <div key={u.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate text-sm text-gray-700">
                  <span className="font-medium text-gray-900">{u.numero}</span>
                  {u.residente && <span className="ml-2 text-gray-400">{u.residente}</span>}
                </span>
                <div className="flex w-36 shrink-0 items-center gap-1">
                  <Input
                    aria-label={`Coeficiente unidad ${u.numero}`}
                    name={`coef_${u.id}`}
                    type="number"
                    step={esPorcentaje ? "0.000001" : "1"}
                    min={0}
                    max={esPorcentaje ? 100 : undefined}
                    value={textos[u.id] ?? ""}
                    onChange={(e) => setTextos((t) => ({ ...t, [u.id]: e.target.value }))}
                    placeholder="0"
                    className="text-right"
                  />
                  <span className="w-4 text-xs text-gray-400">{esPorcentaje ? "%" : "$"}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
            {esPorcentaje ? (
              <p className={`text-sm ${cuadra ? "text-gray-500" : "font-medium text-amber-600"}`}>
                Suma: {suma.toFixed(6).replace(".", ",")}%
                {!cuadra && " — no cuadra con 100% (puedes guardar igual)"}
              </p>
            ) : (
              <p className="text-sm text-gray-500">
                Total mensual: {formatCLP(unidades.reduce((s, u) => {
                  const n = Number.parseInt(textos[u.id] ?? "", 10);
                  return s + (Number.isFinite(n) ? n : 0);
                }, 0))}
              </p>
            )}
            <div className="flex items-center gap-3">
              {state.ok && !pending && <span className="text-sm text-green-600">Guardado ✓</span>}
              <Button type="submit" size="sm" disabled={pending}>
                {pending ? "Guardando…" : "Guardar"}
              </Button>
            </div>
          </div>

          {state.error && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
              {state.error}
            </p>
          )}
        </form>

        {!esquema.esDefault && !esFondoReserva && (
          <form
            action={eliminarEsquema}
            className="mt-3 text-right"
            onSubmit={(e) => {
              if (!confirm(`¿Eliminar el esquema "${esquema.nombre}"?`)) e.preventDefault();
            }}
          >
            <input type="hidden" name="esquemaId" value={esquema.id} />
            <button type="submit" className="text-xs text-gray-400 transition hover:text-red-600">
              Eliminar esquema
            </button>
          </form>
        )}
      </CardBody>
    </Card>
  );
}
