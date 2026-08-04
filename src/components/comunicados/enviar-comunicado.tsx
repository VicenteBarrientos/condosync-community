"use client";

import { useState, useTransition } from "react";
import { enviarComunicadoEmailMasivo, previsualizarComunicadoEmail } from "@/lib/actions/comunicados";
import { EmailPreviewModal } from "@/components/email-preview-modal";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { abrirWhatsApp } from "@/lib/abrir-whatsapp";
import { cn } from "@/lib/utils";

export type DestinatarioComunicado = {
  unidadId: string;
  numero: string;
  nombre: string | null;
  waLink: string | null;
  tieneEmail: boolean;
};

/**
 * Envía el comunicado a sus destinatarios. WhatsApp no permite envío automático sin API de
 * pago, así que se abre un chat por unidad con el mensaje ya escrito (un clic cada uno).
 * El email se manda a todos de una vez, pero primero se muestra un preview editable del
 * mensaje (el mismo para todos) para que el administrador lo revise antes de confirmar.
 */
export function EnviarComunicado({
  comunicadoId,
  destinatarios,
  emailHabilitado,
  esDemo = false,
}: {
  comunicadoId: string;
  destinatarios: DestinatarioComunicado[];
  emailHabilitado: boolean;
  esDemo?: boolean;
}) {
  const [pendingEmail, startEmail] = useTransition();
  const [idx, setIdx] = useState(0);
  const [resultadoEmail, setResultadoEmail] = useState<string | null>(null);
  const [cargandoPreview, setCargandoPreview] = useState(false);
  const [preview, setPreview] = useState<{ subject: string; text: string; destinatarios: number } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const conWhatsApp = destinatarios.filter((d) => d.waLink);
  const conEmail = destinatarios.filter((d) => d.tieneEmail);
  const siguiente = conWhatsApp[idx] ?? null;

  if (destinatarios.length === 0) return null;

  if (esDemo) {
    return (
      <Card className="mb-8 border-gray-200 bg-gray-50">
        <CardBody>
          <p className="text-sm text-gray-600">Los envíos externos están desactivados en modo demo.</p>
        </CardBody>
      </Card>
    );
  }

  function abrirSiguiente() {
    if (!siguiente?.waLink) return;
    abrirWhatsApp(siguiente.waLink);
    setIdx((i) => i + 1);
  }

  function abrirPreview() {
    setResultadoEmail(null);
    setPreviewError(null);
    setCargandoPreview(true);
    startEmail(async () => {
      const r = await previsualizarComunicadoEmail(comunicadoId);
      setCargandoPreview(false);
      if (!r.ok) {
        setResultadoEmail(`✗ ${r.error}`);
        return;
      }
      setPreview({ subject: r.subject, text: r.text, destinatarios: r.destinatarios });
    });
  }

  function confirmarEnvio(subject: string, text: string) {
    startEmail(async () => {
      setPreviewError(null);
      const r = await enviarComunicadoEmailMasivo(comunicadoId, { subject, text });
      if (!r.ok) {
        setPreviewError(r.error ?? "No se pudo enviar");
        return;
      }
      setPreview(null);
      const partes = [`${r.enviados} enviados`];
      if (r.fallidos > 0) partes.push(`${r.fallidos} fallidos`);
      if (r.sinEmail > 0) partes.push(`${r.sinEmail} sin email`);
      setResultadoEmail(`✓ ${partes.join(" · ")}`);
    });
  }

  return (
    <Card className="mb-8 border-blue-200 bg-blue-50/50">
      <CardBody>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-gray-900">
              📤 Enviar comunicado{" "}
              <span className="font-normal text-gray-500">— {destinatarios.length} destinatario(s)</span>
            </p>
            <p className="mt-0.5 text-xs text-gray-500">
              WhatsApp se abre chat por chat (un clic cada uno); el email muestra un preview
              editable y se manda a todos de una vez al confirmar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {conWhatsApp.length > 0 &&
              (siguiente ? (
                <Button size="sm" onClick={abrirSiguiente} className="bg-green-600 hover:bg-green-700">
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
              <Button size="sm" variant="secondary" onClick={abrirPreview} disabled={pendingEmail || cargandoPreview}>
                {cargandoPreview ? "Cargando…" : `Revisar y enviar ${conEmail.length} email${conEmail.length !== 1 ? "s" : ""}`}
              </Button>
            )}
          </div>
        </div>

        {resultadoEmail && (
          <p className={cn("mt-2 text-xs", resultadoEmail.startsWith("✓") ? "text-green-700" : "text-red-600")} aria-live="polite">
            {resultadoEmail}
          </p>
        )}
      </CardBody>

      {preview && (
        <EmailPreviewModal
          note={`Este mismo mensaje se enviará a los ${preview.destinatarios} destinatario(s) con email.`}
          initialSubject={preview.subject}
          initialText={preview.text}
          sending={pendingEmail}
          error={previewError}
          onConfirm={confirmarEnvio}
          onCancel={() => {
            setPreview(null);
            setPreviewError(null);
          }}
        />
      )}
    </Card>
  );
}
