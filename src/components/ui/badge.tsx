import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type Tono = "verde" | "amarillo" | "rojo" | "gris" | "azul";

const tonos: Record<Tono, string> = {
  verde: "bg-green-100 text-green-700",
  amarillo: "bg-amber-100 text-amber-700",
  rojo: "bg-red-100 text-red-700",
  gris: "bg-gray-100 text-gray-600",
  azul: "bg-blue-100 text-blue-700",
};

export function Badge({ tono = "gris", children }: { tono?: Tono; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        tonos[tono]
      )}
    >
      {children}
    </span>
  );
}
