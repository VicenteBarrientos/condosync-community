"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { eliminarComprobante, subirComprobante } from "@/lib/actions/comprobantes";
import { initialFormState } from "@/lib/actions/types";
import { formatFecha } from "@/lib/utils";

export type ComprobanteItem = { id: string; nombreArchivo: string; tamano: number; createdAt: Date | string };

function formatTamano(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ComprobantesPartida({
  partidaId,
  comprobantes,
}: {
  partidaId: string;
  comprobantes: ComprobanteItem[];
}) {
  const [state, formAction, pending] = useActionState(subirComprobante, initialFormState);
  const formRef = useRef<HTMLFormElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const inputId = useId();

  const MAX_TAMANO = 10 * 1024 * 1024; // 10 MB (client-side mirror)

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  function enviarArchivo(formData: FormData) {
    setFileName(null);
    formAction(formData);
  }

  return (
    <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
      {comprobantes.length > 0 ? (
        <ul className="mb-2 space-y-1">
          {comprobantes.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <a href={`/api/comprobantes/${c.id}`} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate font-medium text-blue-600 hover:underline">
                {c.nombreArchivo}
              </a>
              <span className="shrink-0 text-gray-400">
                {formatTamano(c.tamano)} · {formatFecha(c.createdAt)}
              </span>
              <form action={eliminarComprobante}>
                <input type="hidden" name="comprobanteId" value={c.id} />
                <button type="submit" className="shrink-0 text-gray-400 hover:text-red-600">
                  Eliminar
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-2 text-xs text-slate-500">Sin boletas asociadas.</p>
      )}

      <form ref={formRef} action={enviarArchivo} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="partidaId" value={partidaId} />
        <input
          type="file"
          name="archivo"
          accept="application/pdf,image/*"
          required
          id={inputId}
          onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            setFileName(f?.name ?? null);
            if (!f) return setFileError(null);
            if (f.size > MAX_TAMANO) setFileError("El archivo es demasiado grande (max. 10 MB).");
            else setFileError(null);
          }}
          className="sr-only"
        />
        <label htmlFor={inputId} className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-slate-200 transition hover:bg-blue-50 hover:ring-blue-200">
          <svg aria-hidden="true" viewBox="0 0 20 20" className="h-3.5 w-3.5 fill-none stroke-current" strokeWidth="1.8"><path d="M10 14V4m0 0L6.5 7.5M10 4l3.5 3.5M4 12v3.5h12V12" /></svg>
          Adjuntar boleta
        </label>
        {fileName && <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{fileName}</span>}
        <button
          type="submit"
          disabled={pending || Boolean(fileError) || !fileName}
          className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:hidden"
        >
          {pending ? "Subiendo…" : "Subir boleta"}
        </button>
      </form>
      {(state.error || fileError) && <p className="mt-1 text-xs text-red-600">{state.error ?? fileError}</p>}
      {/* debug upload client removed for production safety */}
    </div>
  );
}
