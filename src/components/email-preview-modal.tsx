"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";

const subscribeToClient = () => () => {};

/**
 * Modal de revisión antes de enviar un email: muestra asunto + cuerpo y permite editarlos
 * antes de confirmar. Se usa para avisos de morosos (un mensaje por unidad) y comunicados
 * (un mismo mensaje para todos los destinatarios).
 */
export function EmailPreviewModal({
  to,
  note,
  initialSubject,
  initialText,
  html,
  sending,
  error,
  onConfirm,
  onCancel,
}: {
  to?: string;
  note?: string;
  initialSubject: string;
  initialText: string;
  /** HTML exacto que recibirá el residente. Se muestra aislado en un iframe. */
  html?: string;
  sending: boolean;
  error?: string | null;
  onConfirm: (subject: string, text: string) => void;
  onCancel: () => void;
}) {
  const [subject, setSubject] = useState(initialSubject);
  const [text, setText] = useState(initialText);
  const [vista, setVista] = useState<"correo" | "editar">(html ? "correo" : "editar");
  const isClient = useSyncExternalStore(subscribeToClient, () => true, () => false);

  useEffect(() => {
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function cerrarConEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !sending) onCancel();
    }

    document.addEventListener("keydown", cerrarConEscape);
    return () => {
      document.body.style.overflow = overflowAnterior;
      document.removeEventListener("keydown", cerrarConEscape);
    };
  }, [onCancel, sending]);

  if (!isClient) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/40 p-2 sm:p-4"
      onClick={sending ? undefined : onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="email-preview-title"
        className="my-auto w-full max-w-4xl rounded-xl bg-white p-4 shadow-xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <p id="email-preview-title" className="text-sm font-semibold text-gray-900">
          ✉️ Revisar antes de enviar{to ? ` — ${to}` : ""}
        </p>
        {note && <p className="mt-1 text-xs text-gray-500">{note}</p>}

        {html && (
          <div className="mt-4 flex gap-1 border-b border-gray-200">
            <button
              type="button"
              onClick={() => setVista("correo")}
              className={`border-b-2 px-3 py-2 text-sm font-medium ${vista === "correo" ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500 hover:text-gray-800"}`}
            >
              Vista del correo
            </button>
            <button
              type="button"
              onClick={() => setVista("editar")}
              className={`border-b-2 px-3 py-2 text-sm font-medium ${vista === "editar" ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500 hover:text-gray-800"}`}
            >
              Editar texto
            </button>
          </div>
        )}

        {vista === "correo" && html ? (
          <div className="mt-4 overflow-hidden rounded-lg border border-gray-200 bg-slate-100 p-2">
            <iframe title="Vista previa del correo" sandbox="" srcDoc={html} className="h-[540px] w-full rounded bg-white" />
          </div>
        ) : (
          <div>
            <label className="mb-1 mt-3 block text-xs font-medium text-gray-500">Asunto</label>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              disabled={sending}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:opacity-60"
            />

            <label className="mb-1 mt-3 block text-xs font-medium text-gray-500">Mensaje</label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={sending}
              rows={12}
              className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2 font-mono text-xs disabled:opacity-60"
            />
          </div>
        )}

        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={onCancel} disabled={sending}>
            Cancelar
          </Button>
          <Button size="sm" onClick={() => onConfirm(subject, text)} disabled={sending || !subject.trim() || !text.trim()}>
            {sending ? "Enviando…" : "Enviar correo"}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
