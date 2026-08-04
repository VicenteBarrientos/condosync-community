"use client";

import { useState, useTransition } from "react";
import { crearLinkPago } from "@/lib/actions/pagos";
import { cn } from "@/lib/utils";

/** Genera un link de pago (Mercado Pago) para un cobro y lo abre; permite copiarlo para
 *  pasárselo al residente por WhatsApp o email. */
export function BotonPagoMercadoPago({ cobroId }: { cobroId: string }) {
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [ultimoLink, setUltimoLink] = useState<string | null>(null);

  function generarYAbrir() {
    // Se abre la pestaña ANTES del await para que el navegador no la bloquee como popup
    // (solo permite window.open sin bloqueo dentro del mismo tick del clic del usuario).
    const ventana = window.open("", "_blank");
    startTransition(async () => {
      const r = await crearLinkPago(cobroId);
      if (!r.ok || !r.url) {
        ventana?.close();
        setFeedback({ tipo: "error", texto: r.error ?? "No se pudo generar el link." });
        return;
      }
      setUltimoLink(r.url);
      setFeedback(null);
      if (ventana) ventana.location.href = r.url;
      else window.open(r.url, "_blank", "noopener,noreferrer");
    });
  }

  async function copiarLink() {
    if (!ultimoLink) return;
    try {
      await navigator.clipboard.writeText(ultimoLink);
      setFeedback({ tipo: "ok", texto: "Link copiado ✓" });
    } catch {
      setFeedback({ tipo: "error", texto: "No se pudo copiar. Copia el link manualmente." });
    }
  }

  const chip = "rounded-lg px-2.5 py-1 text-xs font-medium transition disabled:opacity-50";

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={generarYAbrir}
          disabled={pending}
          className={cn(chip, "bg-sky-50 text-sky-700 hover:bg-sky-100")}
        >
          {pending ? "Generando…" : "💳 Pagar"}
        </button>
        {ultimoLink && (
          <button onClick={copiarLink} className={cn(chip, "bg-gray-50 text-gray-600 hover:bg-gray-100")}>
            Copiar link
          </button>
        )}
      </div>
      {feedback && (
        <span className={cn("text-xs", feedback.tipo === "ok" ? "text-green-600" : "text-red-600")}>
          {feedback.texto}
        </span>
      )}
    </div>
  );
}
