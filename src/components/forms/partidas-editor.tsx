"use client";

import type { CategoriaPartida } from "@prisma/client";
import { CATEGORIAS_PARTIDA } from "@/lib/partidas";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatCLP } from "@/lib/utils";

export type EsquemaOpcion = { id: string; nombre: string; esDefault: boolean };

export type FilaPartida = {
  key: number;
  categoria: CategoriaPartida;
  descripcion: string;
  monto: string; // texto del input; se valida al enviar
  esquemaId: string; // "" = esquema default
};

let filaSeq = 1;

export function filaNueva(categoria: CategoriaPartida = "ADMINISTRACION"): FilaPartida {
  return { key: filaSeq++, categoria, descripcion: "", monto: "", esquemaId: "" };
}

export function filasDesdePartidas(
  partidas: { categoria: CategoriaPartida; descripcion: string; monto: number; esquemaId: string | null }[]
): FilaPartida[] {
  return partidas.map((p) => ({
    key: filaSeq++,
    categoria: p.categoria,
    descripcion: p.descripcion,
    monto: String(p.monto),
    esquemaId: p.esquemaId ?? "",
  }));
}

export function partidasJson(filas: FilaPartida[]): string {
  return JSON.stringify(
    filas.map((f) => ({
      categoria: f.categoria,
      descripcion: f.descripcion.trim(),
      monto: Number.parseInt(f.monto, 10),
      esquemaId: f.esquemaId || null,
    }))
  );
}

export function totalPartidas(filas: FilaPartida[]): number {
  return filas.reduce((s, f) => {
    const n = Number.parseInt(f.monto, 10);
    return s + (Number.isFinite(n) && n > 0 ? n : 0);
  }, 0);
}

/** Lista editable de partidas (categoría + descripción + monto + esquema de reparto opcional). */
export function PartidasEditor({
  filas,
  onChange,
  esquemas,
  unidadCount,
}: {
  filas: FilaPartida[];
  onChange: (filas: FilaPartida[]) => void;
  esquemas: EsquemaOpcion[];
  unidadCount: number;
}) {
  const mostrarEsquema = esquemas.length > 1;
  const nombreDefault = esquemas.find((e) => e.esDefault)?.nombre ?? "General";

  function editar(key: number, cambio: Partial<FilaPartida>) {
    onChange(filas.map((f) => (f.key === key ? { ...f, ...cambio } : f)));
  }

  return (
    <div>
      <p className="mb-1 text-sm font-medium text-gray-700">Partidas del gasto</p>
      <p className="mb-3 text-xs text-gray-400">
        Los gastos del mes, ítem por ítem (sueldos, luz, agua, ascensor…). El total se reparte entre las{" "}
        {unidadCount} unidades según sus coeficientes.
      </p>

      <div className="space-y-3">
        {filas.map((f) => (
          <div key={f.key} className="rounded-xl border border-gray-200 p-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[9rem_1fr_8rem]">
              <Select
                aria-label="Categoría"
                value={f.categoria}
                onChange={(e) => editar(f.key, { categoria: e.target.value as CategoriaPartida })}
              >
                {CATEGORIAS_PARTIDA.map((c) => (
                  <option key={c.valor} value={c.valor}>{c.label}</option>
                ))}
              </Select>
              <Input
                aria-label="Descripción"
                placeholder="Ej: ESSAL agua, sueldo conserje"
                value={f.descripcion}
                onChange={(e) => editar(f.key, { descripcion: e.target.value })}
                required
              />
              <Input
                aria-label="Monto (CLP)"
                type="number"
                placeholder="Monto CLP"
                min={1}
                value={f.monto}
                onChange={(e) => editar(f.key, { monto: e.target.value })}
                required
              />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              {mostrarEsquema ? (
                <select
                  aria-label="Esquema de reparto"
                  className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-600"
                  value={f.esquemaId}
                  onChange={(e) => editar(f.key, { esquemaId: e.target.value })}
                >
                  <option value="">Reparto: {nombreDefault} (default)</option>
                  {esquemas
                    .filter((e) => !e.esDefault)
                    .map((e) => (
                      <option key={e.id} value={e.id}>Reparto: {e.nombre}</option>
                    ))}
                </select>
              ) : (
                <span />
              )}
              {filas.length > 1 && (
                <button
                  type="button"
                  onClick={() => onChange(filas.filter((x) => x.key !== f.key))}
                  className="text-xs text-gray-400 transition hover:text-red-600"
                >
                  Quitar
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onChange([...filas, filaNueva(filas[filas.length - 1]?.categoria)])}
          className="text-sm font-medium text-blue-600 transition hover:text-blue-700"
        >
          + Agregar partida
        </button>
        <p className="text-sm text-gray-500">
          Total del mes: <span className="font-semibold text-gray-900">{formatCLP(totalPartidas(filas))}</span>
        </p>
      </div>
    </div>
  );
}
