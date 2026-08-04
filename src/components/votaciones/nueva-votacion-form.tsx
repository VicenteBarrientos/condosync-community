"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { crearVotacion } from "@/lib/actions/votaciones";
import { initialFormState } from "@/lib/actions/types";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

let opcionSeq = 1;

export function NuevaVotacionForm({ condominioId }: { condominioId: string }) {
  const [state, formAction, pending] = useActionState(crearVotacion, initialFormState);
  const [opciones, setOpciones] = useState<number[]>([opcionSeq++, opcionSeq++]);
  const formRef = useRef<HTMLFormElement>(null);
  const ultimoOk = useRef(false);

  useEffect(() => {
    if (state.ok && !ultimoOk.current) {
      formRef.current?.reset();
      // setState diferido para no encadenar renders dentro del efecto (regla react-hooks).
      const t = setTimeout(() => setOpciones([opcionSeq++, opcionSeq++]), 0);
      ultimoOk.current = true;
      return () => clearTimeout(t);
    }
    if (!state.ok) ultimoOk.current = false;
  }, [state.ok]);

  return (
    <Card>
      <CardBody>
        <h3 className="mb-1 text-base font-semibold text-gray-900">Nueva votación</h3>
        <p className="mb-4 text-xs text-gray-400">
          Cada unidad vota una vez desde su portal (puede cambiar su voto mientras esté abierta). Los resultados se
          muestran por conteo y ponderados por coeficiente de copropiedad.
        </p>
        <form ref={formRef} action={formAction} className="space-y-4">
          <input type="hidden" name="condominioId" value={condominioId} />
          <Input label="Pregunta" name="titulo" required maxLength={150} placeholder="Ej: ¿Aprobamos pintar la fachada este año?" />
          <Textarea label="Descripción (opcional)" name="descripcion" rows={2} maxLength={2000} placeholder="Contexto, presupuesto, alternativas…" />

          <div>
            <p className="mb-2 text-sm font-medium text-gray-700">Opciones</p>
            <div className="space-y-2">
              {opciones.map((key, i) => (
                <div key={key} className="flex items-center gap-2">
                  <div className="flex-1">
                    <Input aria-label={`Opción ${i + 1}`} name="opciones" maxLength={100} placeholder={i === 0 ? "Ej: Sí, aprobar" : i === 1 ? "Ej: No, rechazar" : `Opción ${i + 1}`} />
                  </div>
                  {opciones.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setOpciones((o) => o.filter((k) => k !== key))}
                      className="text-xs text-gray-400 hover:text-red-600"
                    >
                      Quitar
                    </button>
                  )}
                </div>
              ))}
            </div>
            {opciones.length < 10 && (
              <button
                type="button"
                onClick={() => setOpciones((o) => [...o, opcionSeq++])}
                className="mt-2 text-sm font-medium text-blue-600 hover:text-blue-700"
              >
                + Agregar opción
              </button>
            )}
          </div>

          <div className="max-w-xs">
            <Input label="Fecha de cierre (opcional)" name="fechaCierre" type="date" hint="Pasada esta fecha ya no se puede votar. También puedes cerrarla a mano." />
          </div>

          {state.error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
              {state.error}
            </p>
          )}
          {state.ok && !pending && <p className="text-sm text-green-600">✓ Votación creada — los residentes ya pueden votar.</p>}

          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            {pending ? "Creando…" : "Crear votación"}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
