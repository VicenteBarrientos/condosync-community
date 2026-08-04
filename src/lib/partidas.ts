import type { CategoriaPartida } from "@prisma/client";

/** Categorías de partida con su etiqueta en español, en el orden en que se muestran. */
export const CATEGORIAS_PARTIDA: { valor: CategoriaPartida; label: string }[] = [
  { valor: "ADMINISTRACION", label: "Administración" },
  { valor: "CONSUMO", label: "Consumos" },
  { valor: "CONSERVACION", label: "Conservación" },
  { valor: "OTROS", label: "Otros" },
];

const porValor = new Map(CATEGORIAS_PARTIDA.map((c) => [c.valor, c.label]));

export function categoriaPartidaLabel(categoria: CategoriaPartida): string {
  return porValor.get(categoria) ?? categoria;
}

export function esCategoriaPartida(v: string): v is CategoriaPartida {
  return porValor.has(v as CategoriaPartida);
}
