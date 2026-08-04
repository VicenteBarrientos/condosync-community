"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export type SortDir = "asc" | "desc";

export type SortState<K extends string = string> = {
  key: K;
  dir: SortDir;
};

/** Compara strings con orden natural (101 < 2A numérico). */
export function compareText(a: string | null | undefined, b: string | null | undefined, dir: SortDir): number {
  const left = (a ?? "").trim();
  const right = (b ?? "").trim();
  const cmp = left.localeCompare(right, "es", { numeric: true, sensitivity: "base" });
  return dir === "asc" ? cmp : -cmp;
}

export function compareNumber(a: number | null | undefined, b: number | null | undefined, dir: SortDir): number {
  const left = a ?? 0;
  const right = b ?? 0;
  const cmp = left === right ? 0 : left < right ? -1 : 1;
  return dir === "asc" ? cmp : -cmp;
}

export function compareDate(a: Date | string | number | null | undefined, b: Date | string | number | null | undefined, dir: SortDir): number {
  const left = a == null ? 0 : new Date(a).getTime();
  const right = b == null ? 0 : new Date(b).getTime();
  const cmp = left === right ? 0 : left < right ? -1 : 1;
  return dir === "asc" ? cmp : -cmp;
}

export function useSortState<K extends string>(initialKey: K, initialDir: SortDir = "asc") {
  const [sort, setSort] = useState<SortState<K>>({ key: initialKey, dir: initialDir });

  function toggle(key: K) {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }
    );
  }

  return { sort, toggle };
}

/** Encabezado de tabla clickeable (estilo Power BI / Excel). */
export function SortableTh({
  label,
  active,
  dir,
  onClick,
  align = "left",
  className,
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  align?: "left" | "right" | "center";
  className?: string;
}) {
  const alignClass = align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";
  const marker = active ? (dir === "asc" ? "▲" : "▼") : "⇅";

  return (
    <th
      className={cn("px-4 py-3 font-medium text-gray-500", alignClass, className)}
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md transition hover:text-gray-900",
          active ? "text-blue-700" : "text-gray-500",
          align === "right" && "ml-auto",
          align === "center" && "mx-auto"
        )}
        title={`Ordenar por ${label}`}
      >
        <span>{label}</span>
        <span className={cn("text-[10px] leading-none", active ? "text-blue-500" : "text-gray-300")} aria-hidden>
          {marker}
        </span>
      </button>
    </th>
  );
}

/** Hook de conveniencia: ordena una lista con un getter de valor. */
export function useSortedRows<T, K extends string>(
  rows: T[],
  sort: SortState<K>,
  compare: (a: T, b: T, key: K, dir: SortDir) => number
) {
  return useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => compare(a, b, sort.key, sort.dir));
    return copy;
  }, [rows, sort, compare]);
}
