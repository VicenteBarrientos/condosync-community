import type { CategoriaPartida } from "@prisma/client";
import { CATEGORIAS_PARTIDA, categoriaPartidaLabel } from "./partidas";

export type PartidaLineaColilla = { descripcion: string; monto: number };

export type PartidaGrupoColilla = {
  categoria: string;
  items: PartidaLineaColilla[];
  subtotal: number;
};

export function agruparPartidasDetalle(
  partidas: { categoria: CategoriaPartida; descripcion: string; monto: number }[]
): PartidaGrupoColilla[] {
  const orden = CATEGORIAS_PARTIDA.map((c) => c.valor);
  const grupos = new Map<CategoriaPartida, PartidaLineaColilla[]>();

  for (const p of partidas) {
    const lista = grupos.get(p.categoria) ?? [];
    lista.push({ descripcion: p.descripcion, monto: p.monto });
    grupos.set(p.categoria, lista);
  }

  return orden
    .filter((cat) => grupos.has(cat))
    .map((cat) => {
      const items = grupos.get(cat)!;
      return {
        categoria: categoriaPartidaLabel(cat),
        items,
        subtotal: items.reduce((s, i) => s + i.monto, 0),
      };
    });
}