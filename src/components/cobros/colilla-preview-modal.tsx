"use client";

import { Button } from "@/components/ui/button";

export function ColillaPreviewModal({
  imprimirUrl,
  pdfUrl,
  cantidad,
  onClose,
}: {
  imprimirUrl: string;
  pdfUrl: string;
  cantidad: number;
  onClose: () => void;
}) {
  const embedUrl = `${imprimirUrl}${imprimirUrl.includes("?") ? "&" : "?"}embed=1`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-gray-900">Vista previa de colillas</p>
            <p className="text-xs text-gray-500">
              {cantidad} unidad{cantidad === 1 ? "" : "es"} con el filtro activo · revisá antes de descargar
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button size="sm" variant="secondary" onClick={onClose}>
              Cerrar
            </Button>
            <a href={pdfUrl} className="inline-flex">
              <Button size="sm">Descargar PDF</Button>
            </a>
          </div>
        </div>
        <iframe
          title="Vista previa colillas"
          src={embedUrl}
          className="min-h-0 flex-1 w-full border-0 bg-slate-100"
        />
      </div>
    </div>
  );
}