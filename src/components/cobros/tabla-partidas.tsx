"use client";

import type { CategoriaPartida } from "@prisma/client";
import { ComprobantesPartida, type ComprobanteItem } from "@/components/cobros/comprobantes-gasto";
import {
  SortableTh,
  compareNumber,
  compareText,
  useSortState,
  useSortedRows,
  type SortDir,
} from "@/components/ui/sortable";
import { categoriaPartidaLabel } from "@/lib/partidas";
import { formatCLP } from "@/lib/utils";

export type FilaPartida = {
  id: string;
  descripcion: string;
  categoria: CategoriaPartida;
  monto: number;
  esquemaNombre: string | null;
  comprobantes: ComprobanteItem[];
};

type SortKey = "descripcion" | "categoria" | "monto";

function comparePartidas(a: FilaPartida, b: FilaPartida, key: SortKey, dir: SortDir): number {
  switch (key) {
    case "descripcion":
      return compareText(a.descripcion, b.descripcion, dir);
    case "categoria":
      return compareText(categoriaPartidaLabel(a.categoria), categoriaPartidaLabel(b.categoria), dir);
    case "monto":
      return compareNumber(a.monto, b.monto, dir);
    default:
      return 0;
  }
}

export function TablaPartidas({ partidas }: { partidas: FilaPartida[] }) {
  const { sort, toggle } = useSortState<SortKey>("monto", "desc");
  const ordenadas = useSortedRows(partidas, sort, comparePartidas);
  const total = partidas.reduce((s, p) => s + p.monto, 0);

  return (
    <div className="overflow-x-auto border-t border-gray-100">
      <table className="min-w-[640px] w-full text-sm">
        <thead className="sticky top-0 z-10 border-b border-gray-100 bg-gray-50 text-left">
          <tr>
            <SortableTh
              label="Descripción"
              active={sort.key === "descripcion"}
              dir={sort.dir}
              onClick={() => toggle("descripcion")}
            />
            <SortableTh
              label="Categoría"
              active={sort.key === "categoria"}
              dir={sort.dir}
              onClick={() => toggle("categoria")}
            />
            <SortableTh
              label="Monto"
              active={sort.key === "monto"}
              dir={sort.dir}
              onClick={() => toggle("monto")}
              align="right"
            />
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {ordenadas.map((p) => (
            <tr key={p.id} className="hover:bg-gray-50">
              <td className="px-4 py-3 text-gray-900">
                <div>{p.descripcion}</div>
                {p.esquemaNombre && (
                  <p className="mt-0.5 text-xs text-gray-400">Reparto {p.esquemaNombre}</p>
                )}
                <ComprobantesPartida partidaId={p.id} comprobantes={p.comprobantes} />
              </td>
              <td className="px-4 py-3 text-gray-600">{categoriaPartidaLabel(p.categoria)}</td>
              <td className="px-4 py-3 text-right font-medium text-gray-900 tabular-nums">
                {formatCLP(p.monto)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="sticky bottom-0 border-t border-gray-200 bg-gray-50 font-semibold text-gray-900">
          <tr>
            <td className="px-4 py-3" colSpan={2}>
              Total partidas ({partidas.length})
            </td>
            <td className="px-4 py-3 text-right tabular-nums">{formatCLP(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
