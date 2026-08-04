"use client";

import { useState, useTransition } from "react";
import { registrarAvisoWhatsApp, enviarAvisoEmail, previsualizarAvisoEmail } from "@/lib/actions/avisos";
import { EmailPreviewModal } from "@/components/email-preview-modal";
import { Button } from "@/components/ui/button";
import { abrirWhatsApp } from "@/lib/abrir-whatsapp";

export type PendienteAviso = {
  cobroId: string;
  numero: string;
  nombre: string | null;
  waLink: string | null;
  tieneEmail: boolean;
};

/**
 * Aviso masivo a los cobros pendientes del mes.
 * WhatsApp no permite envíos automáticos sin API de pago, así que se recorre la cola
 * un clic por chat. El email también se recorre uno por uno: cada clic muestra un preview
 * editable del mensaje antes de mandarlo, para que el administrador lo revise primero.
 */
export function AvisarMorosos({
  pendientes,
  morososCount,
  emailHabilitado,
  esDemo = false,
}: {
  gastoId: string;
  pendientes: PendienteAviso[];
  morososCount: number;
  emailHabilitado: boolean;
  esDemo?: boolean;
}) {
  const [pendingWa, startWa] = useTransition();
  const [idx, setIdx] = useState(0);
  const [emailIdx, setEmailIdx] = useState(0);
  const [enviadosEmail, setEnviadosEmail] = useState(0);
  const [cargandoPreview, setCargandoPreview] = useState(false);
  const [preview, setPreview] = useState<{ to: string; subject: string; text: string; html: string } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const conWhatsApp = pendientes.filter((p) => p.waLink);
  const conEmail = pendientes.filter((p) => p.tieneEmail);
  const siguiente = conWhatsApp[idx] ?? null;
  const siguienteEmail = conEmail[emailIdx] ?? null;

  if (pendientes.length === 0) return null;

  if (esDemo) {
    return <p className="text-sm text-gray-500">Los envíos externos están desactivados en modo demo.</p>;
  }

  function abrirSiguiente() {
    const actual = siguiente;
    if (!actual?.waLink) return;
    abrirWhatsApp(actual.waLink);
    setIdx((i) => i + 1);
    startWa(async () => {
      await registrarAvisoWhatsApp(actual.cobroId);
    });
  }

  function abrirPreviewSiguienteEmail() {
    const actual = siguienteEmail;
    if (!actual) return;
    setPreviewError(null);
    setCargandoPreview(true);
    startWa(async () => {
      const r = await previsualizarAvisoEmail(actual.cobroId);
      setCargandoPreview(false);
      if (!r.ok) {
        setPreviewError(r.error);
        return;
      }
      setPreview({ to: r.to, subject: r.subject, text: r.text, html: r.html });
    });
  }

  function confirmarEnvioEmail(subject: string, text: string) {
    const actual = siguienteEmail;
    if (!actual) return;
    setEnviando(true);
    setPreviewError(null);
    startWa(async () => {
      const r = await enviarAvisoEmail(actual.cobroId, { subject, text });
      setEnviando(false);
      if (!r.ok) {
        setPreviewError(r.error ?? "No se pudo enviar");
        return;
      }
      setPreview(null);
      setEnviadosEmail((c) => c + 1);
      setEmailIdx((i) => i + 1);
    });
  }

  return (
    <section className="rounded-lg border border-amber-200 bg-amber-50/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-gray-900">
              Avisar a todos{" "}
              <span className="font-normal text-gray-500">
                — {pendientes.length} pendiente{pendientes.length !== 1 ? "s" : ""}
                {morososCount > 0 && `, ${morososCount} moroso${morososCount !== 1 ? "s" : ""}`}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-gray-500">
              WhatsApp se abre chat por chat (un clic cada uno); el email también va uno por uno,
              mostrando un preview editable antes de cada envío.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {conWhatsApp.length > 0 &&
              (siguiente ? (
                <Button size="sm" onClick={abrirSiguiente} disabled={pendingWa} className="bg-green-600 hover:bg-green-700">
                  WhatsApp a {siguiente.numero}
                  {siguiente.nombre ? ` (${siguiente.nombre.split(" ")[0]})` : ""} · {idx + 1} de {conWhatsApp.length}
                </Button>
              ) : (
                <span className="flex items-center gap-2 text-sm text-green-700">
                  ✓ {conWhatsApp.length} chats abiertos
                  <button onClick={() => setIdx(0)} className="text-xs text-gray-400 underline hover:text-gray-600">
                    repetir
                  </button>
                </span>
              ))}

            {conEmail.length > 0 && emailHabilitado && (
              <>
                {siguienteEmail ? (
                  <Button size="sm" variant="secondary" onClick={abrirPreviewSiguienteEmail} disabled={cargandoPreview}>
                    {cargandoPreview
                      ? "Cargando…"
                      : `Revisar email a ${siguienteEmail.numero}${
                          siguienteEmail.nombre ? ` (${siguienteEmail.nombre.split(" ")[0]})` : ""
                        } · ${emailIdx + 1} de ${conEmail.length}`}
                  </Button>
                ) : (
                  <span className="flex items-center gap-2 text-sm text-green-700">
                    ✓ {enviadosEmail} email{enviadosEmail !== 1 ? "s" : ""} enviado{enviadosEmail !== 1 ? "s" : ""}
                    <button onClick={() => setEmailIdx(0)} className="text-xs text-gray-400 underline hover:text-gray-600">
                      repetir
                    </button>
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {previewError && !preview && (
          <p className="mt-2 text-xs text-red-600" aria-live="polite">
            ✗ {previewError}
          </p>
        )}
      {preview && (
        <EmailPreviewModal
          to={preview.to}
          note={`Email ${emailIdx + 1} de ${conEmail.length} en esta tanda.`}
          initialSubject={preview.subject}
          initialText={preview.text}
          html={preview.html}
          sending={enviando}
          error={previewError}
          onConfirm={confirmarEnvioEmail}
          onCancel={() => {
            setPreview(null);
            setPreviewError(null);
          }}
        />
      )}
    </section>
  );
}
