"use client";

import { Button } from "@/components/ui/button";

export function ImprimirToolbar({ periodo, cantidad }: { periodo: string; cantidad: number }) {
  return (
    <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-gray-200 bg-white/95 px-4 py-3 print:hidden">
      <div>
        <p className="text-sm font-semibold text-gray-900">Vista de impresión — {periodo}</p>
        <p className="text-xs text-gray-500">{cantidad} colilla{cantidad === 1 ? "" : "s"} · Ctrl+P o el botón Imprimir</p>
      </div>
      <Button size="sm" onClick={() => window.print()}>
        Imprimir
      </Button>
    </div>
  );
}