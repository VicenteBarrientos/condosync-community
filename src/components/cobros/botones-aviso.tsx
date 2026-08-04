"use client";

import { useTransition, useState } from "react";
import { registrarAvisoWhatsApp, enviarAvisoEmail, previsualizarAvisoEmail } from "@/lib/actions/avisos";
import { EmailPreviewModal } from "@/components/email-preview-modal";
import { abrirWhatsApp } from "@/lib/abrir-whatsapp";
import { cn } from "@/lib/utils";

export function BotonesAviso({
  cobroId,
  whatsappLink,
  tieneEmail,
  emailHabilitado,
  soloEmail = false,
  esDemo = false,
}: {
  cobroId: string;
  whatsappLink: string | null;
  tieneEmail: boolean;
  emailHabilitado: boolean;
  soloEmail?: boolean;
  esDemo?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [cargandoPreview, setCargandoPreview] = useState(false);
  const [preview, setPreview] = useState<{ to: string; subject: string; text: string; html: string } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function avisarWhatsApp() {
    if (esDemo) return;
    if (whatsappLink) abrirWhatsApp(whatsappLink);
    startTransition(async () => {
      const r = await registrarAvisoWhatsApp(cobroId);
      setFeedback(
        r.ok
          ? { tipo: "ok", texto: "Se abrió WhatsApp con el mensaje listo" }
          : { tipo: "error", texto: r.error ?? "No se pudo registrar" }
      );
    });
  }

  function abrirPreviewEmail() {
    setFeedback(null);
    setCargandoPreview(true);
    startTransition(async () => {
      const r = await previsualizarAvisoEmail(cobroId);
      setCargandoPreview(false);
      if (!r.ok) {
        setFeedback({ tipo: "error", texto: r.error });
        return;
      }
      setPreview({ to: r.to, subject: r.subject, text: r.text, html: r.html });
    });
  }

  function confirmarEnvioEmail(subject: string, text: string) {
    setEnviando(true);
    setPreviewError(null);
    startTransition(async () => {
      const r = await enviarAvisoEmail(cobroId, { subject, text });
      setEnviando(false);
      if (!r.ok) {
        setPreviewError(r.error ?? "No se pudo enviar");
        return;
      }
      setPreview(null);
      setFeedback({ tipo: "ok", texto: "Email enviado" });
    });
  }

  const chip = "rounded-lg px-2.5 py-1 text-xs font-medium transition disabled:opacity-50";

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {!soloEmail && whatsappLink && !esDemo ? (
          <button onClick={avisarWhatsApp} disabled={pending} className={cn(chip, "bg-green-600 text-white hover:bg-green-700")}>
            WhatsApp
          </button>
        ) : !soloEmail ? (
          <span
            className={cn(chip, "cursor-not-allowed bg-gray-100 text-gray-300")}
            title={esDemo ? "Envíos desactivados en modo demo" : "Sin teléfono registrado"}
          >
            WhatsApp
          </span>
        ) : null}
        {tieneEmail && emailHabilitado && !esDemo ? (
          <button
            onClick={abrirPreviewEmail}
            disabled={pending}
            className={cn(chip, "bg-blue-50 text-blue-700 hover:bg-blue-100", soloEmail && "p-2")}
            title="Preparar email de cobro"
            aria-label="Preparar email de cobro"
          >
            {soloEmail ? (
              <span className={cargandoPreview ? "animate-pulse" : undefined}><MailIcon /></span>
            ) : cargandoPreview ? "Cargando…" : "Email"}
          </button>
        ) : (
          <span
            className={cn(chip, "cursor-not-allowed bg-gray-100 text-gray-300", soloEmail && "p-2")}
            title={
              esDemo
                ? "Envíos desactivados en modo demo"
                : !tieneEmail
                  ? "Sin email registrado"
                  : "Email no configurado (falta RESEND_API_KEY)"
            }
            aria-label={!tieneEmail ? "Sin email registrado" : "Email no configurado"}
          >
            {soloEmail ? <MailIcon /> : "Email"}
          </span>
        )}
      </div>
      {feedback && (
        <span className={cn("text-xs", feedback.tipo === "ok" ? "text-green-600" : "text-red-600")}>
          {feedback.texto}
        </span>
      )}

      {preview && (
        <EmailPreviewModal
          to={preview.to}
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
    </div>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}
