"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { crearPagoWebpay } from "@/lib/actions/pagos";
import { cn } from "@/lib/utils";

/** Genera una transacción Webpay Plus para un cobro y redirige a Transbank a pagar. */
export function BotonPagoWebpay({ cobroId, modoPrueba = false }: { cobroId: string; modoPrueba?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [ultimoLink, setUltimoLink] = useState<string | null>(null);

  function generarYRedirigir() {
    startTransition(async () => {
      const r = await crearPagoWebpay(cobroId);
      if (!r.ok || !r.token || !r.url) {
        setFeedback({ tipo: "error", texto: r.error ?? "No se pudo iniciar el pago." });
        return;
      }
      const linkInicio = `/pagos/webpay/iniciar?token=${encodeURIComponent(r.token)}&url=${encodeURIComponent(r.url)}`;
      setUltimoLink(linkInicio);
      setFeedback(null);
      router.push(linkInicio);
    });
  }

  async function copiarLink() {
    if (!ultimoLink) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${ultimoLink}`);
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
          onClick={generarYRedirigir}
          disabled={pending}
          className={cn(chip, "bg-red-50 text-red-700 hover:bg-red-100")}
        >
          {pending ? "Generando…" : `🏦 Webpay${modoPrueba ? " (prueba)" : ""}`}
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
