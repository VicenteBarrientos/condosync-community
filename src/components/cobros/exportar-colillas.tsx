"use client";

import { useMemo, useState, useTransition } from "react";
import type { MedioEntrega } from "@prisma/client";
import {
  enviarColillaPorEmail,
  prepararColillaWhatsApp,
  previsualizarEnvioColillaEmail,
  registrarColillaWhatsApp,
} from "@/lib/actions/colillas";
import { urlExportPdfLibro, type FiltroExportColilla } from "@/lib/colilla-filtros";
import { medioEntregaLabel } from "@/lib/medio-entrega";
import { ColillaPreviewModal } from "@/components/cobros/colilla-preview-modal";
import { EmailPreviewModal } from "@/components/email-preview-modal";
import { Button, buttonVariants } from "@/components/ui/button";
import { abrirWhatsApp as openWhatsAppLink } from "@/lib/abrir-whatsapp";
import { cn } from "@/lib/utils";

export type FilaExportColilla = {
  cobroId: string;
  unidadId: string;
  numero: string;
  residenteNombre: string | null;
  monto: number;
  estado: "PAGADO" | "PENDIENTE";
  moroso: boolean;
  medioEntrega: MedioEntrega;
  tieneEmail: boolean;
  tieneWhatsApp: boolean;
};

const FILTROS: { valor: FiltroExportColilla; label: string }[] = [
  { valor: "todas", label: "Todas" },
  { valor: "impreso", label: "Solo impreso" },
  { valor: "digital", label: "Solo digital" },
  { valor: "morosas", label: "Solo morosas" },
];

export function ExportarColillas({
  edificioId,
  gastoId,
  totalUnidades,
  filas,
  emailHabilitado,
}: {
  edificioId: string;
  gastoId: string;
  totalUnidades: number;
  filas: FilaExportColilla[];
  emailHabilitado: boolean;
}) {
  const [filtro, setFiltro] = useState<FiltroExportColilla>("todas");
  const [pending, startTransition] = useTransition();
  const [emailIdx, setEmailIdx] = useState(0);
  const [waIdx, setWaIdx] = useState(0);
  const [enviadosEmail, setEnviadosEmail] = useState(0);
  const [previewColillas, setPreviewColillas] = useState(false);
  const [preview, setPreview] = useState<{ cobroId: string; to: string; subject: string; text: string; html: string } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const basePdf = `/edificios/${edificioId}/cobro/${gastoId}/exportar/pdf`;
  const baseImprimir = `/edificios/${edificioId}/cobro/${gastoId}/imprimir`;
  const baseChecklist = `/edificios/${edificioId}/cobro/${gastoId}/exportar/checklist`;

  const filtradas = useMemo(() => {
    return filas.filter((f) => {
      if (filtro === "impreso" && f.medioEntrega !== "IMPRESO") return false;
      if (filtro === "digital" && f.medioEntrega === "IMPRESO") return false;
      if (filtro === "morosas" && !f.moroso) return false;
      return true;
    });
  }, [filas, filtro]);

  const conteos = useMemo(() => {
    const impreso = filas.filter((f) => f.medioEntrega === "IMPRESO").length;
    const email = filas.filter((f) => f.medioEntrega === "EMAIL").length;
    const wa = filas.filter((f) => f.medioEntrega === "WHATSAPP").length;
    const morosas = filas.filter((f) => f.moroso).length;
    return { impreso, email, wa, morosas };
  }, [filas]);

  const digitalesEmail = filas.filter((f) => f.medioEntrega === "EMAIL" && f.tieneEmail);
  const digitalesWa = filas.filter((f) => f.medioEntrega === "WHATSAPP" && f.tieneWhatsApp);
  // Unidades configuradas para envío digital pero sin el dato de contacto cargado: quedan
  // fuera de la cola real (digitalesEmail/digitalesWa) sin que el conteo del resumen lo
  // muestre — antes esto pasaba completamente desapercibido para el admin.
  const sinEmail = conteos.email - digitalesEmail.length;
  const sinWa = conteos.wa - digitalesWa.length;
  const siguienteEmail = digitalesEmail[emailIdx] ?? null;
  const siguienteWa = digitalesWa[waIdx] ?? null;

  const pctEmail =
    digitalesEmail.length > 0 ? Math.round((enviadosEmail / digitalesEmail.length) * 100) : 0;
  const pctWa =
    digitalesWa.length > 0 ? Math.round((waIdx / digitalesWa.length) * 100) : 0;

  const pdfUrl = urlExportPdfLibro(basePdf, { filtro: filtro === "todas" ? undefined : filtro });
  const imprimirUrl = urlExportPdfLibro(baseImprimir, { filtro: filtro === "todas" ? undefined : filtro });
  const checklistUrl = urlExportPdfLibro(baseChecklist, { filtro: filtro === "todas" ? undefined : filtro });
  const hayDigital = digitalesEmail.length > 0 || digitalesWa.length > 0;

  function abrirPreviewEmail() {
    const actual = siguienteEmail;
    if (!actual) return;
    setPreviewError(null);
    setEnviando(true);
    startTransition(async () => {
      const r = await previsualizarEnvioColillaEmail(actual.cobroId);
      setEnviando(false);
      if (!r.ok) {
        setPreviewError(r.error);
        return;
      }
      setPreview({ cobroId: actual.cobroId, to: r.to, subject: r.subject, text: r.text, html: r.html });
    });
  }

  function confirmarEmail(subject: string, text: string) {
    if (!preview) return;
    setEnviando(true);
    setPreviewError(null);
    startTransition(async () => {
      const r = await enviarColillaPorEmail(preview.cobroId, { subject, text });
      setEnviando(false);
      if (!r.ok) {
        setPreviewError(r.error ?? "No se pudo enviar");
        return;
      }
      setPreview(null);
      setEnviadosEmail((n) => n + 1);
      setEmailIdx((i) => i + 1);
    });
  }

  function abrirWhatsApp() {
    const actual = siguienteWa;
    if (!actual) return;
    startTransition(async () => {
      const r = await prepararColillaWhatsApp(actual.cobroId);
      if (!r.ok) {
        setPreviewError(r.error);
        return;
      }
      setPreviewError(null);
      openWhatsAppLink(r.waLink);
      const registro = await registrarColillaWhatsApp(actual.cobroId, r.mensaje);
      if (!registro.ok) {
        // El mensaje de WhatsApp ya se abrió (no se puede deshacer), pero si el registro en
        // base falla no avanzamos el contador — mostrar la unidad como "enviada" sin que haya
        // quedado un Aviso guardado desincroniza el progreso de lo realmente registrado.
        setPreviewError(registro.error ?? "No pudimos registrar el envío. Intenta de nuevo con esta unidad.");
        return;
      }
      setWaIdx((i) => i + 1);
    });
  }

  function chipClass(valor: FiltroExportColilla, activo: boolean) {
    if (valor === "morosas") {
      const hayMorosas = conteos.morosas > 0;
      if (activo) return "bg-red-600 text-white";
      if (hayMorosas) return "bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100";
      return "bg-slate-100 text-slate-600 hover:bg-slate-200";
    }
    return activo ? "bg-blue-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200";
  }

  return (
    <>
      <div className="space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-950">Canal de entrega</p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600">
              <span className="rounded-full bg-slate-100 px-2.5 py-1"><strong className="text-slate-900">{totalUnidades}</strong> unidades</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1"><strong className="text-slate-900">{conteos.impreso}</strong> impresas</span>
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-700"><strong>{conteos.email + conteos.wa}</strong> digitales</span>
            </div>
            {(sinEmail > 0 || sinWa > 0) && (
              <p className="mt-1 text-xs text-amber-700">
                ⚠{" "}
                {[
                  sinEmail > 0 ? `${sinEmail} sin email registrado` : null,
                  sinWa > 0 ? `${sinWa} sin WhatsApp registrado` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                : no se van a enviar hasta que se cargue el dato de contacto en la unidad.
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-50 p-1.5 ring-1 ring-slate-200">
            {FILTROS.map((f) => (
              <button
                key={f.valor}
                type="button"
                onClick={() => setFiltro(f.valor)}
                aria-pressed={filtro === f.valor}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  chipClass(f.valor, filtro === f.valor)
                )}
              >
                {f.label}
                {f.valor !== "todas" && (
                  <span className="ml-1 opacity-70">
                    (
                    {f.valor === "impreso"
                      ? conteos.impreso
                      : f.valor === "digital"
                        ? conteos.email + conteos.wa
                        : conteos.morosas}
                    )
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className={cn("grid gap-3", hayDigital ? "lg:grid-cols-2" : "lg:grid-cols-1")}>
          <div className="rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="rounded-lg bg-white p-2 text-slate-700 shadow-sm ring-1 ring-slate-200">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.8"><path d="M7 9V3h10v6M7 18H4V9h16v9h-3m-10-4h10v7H7z" /></svg>
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-950">Libro para conserjería</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {filtradas.length} colilla{filtradas.length === 1 ? "" : "s"} en el PDF según el filtro activo.
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a
                href={pdfUrl}
                className={cn(buttonVariants({ size: "sm", variant: "primary" }), "shadow-sm")}
              >
                Descargar PDF
              </a>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setPreviewColillas(true)}
                disabled={filtradas.length === 0}
              >
                Previsualizar
              </Button>
              <a
                href={imprimirUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "secondary", size: "sm" })}
              >
                Imprimir ahora
              </a>
              <a href={checklistUrl} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Checklist conserje
              </a>
            </div>
          </div>

          {hayDigital && (
            <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-4 sm:p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Enviar digital</p>
              <p className="mt-0.5 text-xs text-gray-500">
                Solo residentes con medio {medioEntregaLabel("EMAIL")} o {medioEntregaLabel("WHATSAPP")}. Un envío por clic.
              </p>

              <div className="mt-3 space-y-3">
                {digitalesEmail.length > 0 && emailHabilitado && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-gray-500">
                      <span>
                        {siguienteEmail
                          ? `Email · unidad ${siguienteEmail.numero}`
                          : `${enviadosEmail} email${enviadosEmail !== 1 ? "s" : ""} enviado${enviadosEmail !== 1 ? "s" : ""}`}
                      </span>
                      <span className="tabular-nums">
                        {enviadosEmail}/{digitalesEmail.length}
                      </span>
                    </div>
                    <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-green-500 transition-all"
                        style={{ width: `${pctEmail}%` }}
                      />
                    </div>
                    {siguienteEmail && (
                      <Button size="sm" variant="secondary" onClick={abrirPreviewEmail} disabled={pending || enviando}>
                        Enviar email colilla
                      </Button>
                    )}
                  </div>
                )}

                {digitalesWa.length > 0 && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-gray-500">
                      <span>
                        {siguienteWa
                          ? `WhatsApp · unidad ${siguienteWa.numero}`
                          : `${digitalesWa.length} WhatsApp preparados`}
                      </span>
                      <span className="tabular-nums">
                        {waIdx}/{digitalesWa.length}
                      </span>
                    </div>
                    <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-green-500 transition-all"
                        style={{ width: `${pctWa}%` }}
                      />
                    </div>
                    {siguienteWa && (
                      <Button
                        size="sm"
                        onClick={abrirWhatsApp}
                        disabled={pending}
                        className="bg-green-600 hover:bg-green-700"
                      >
                        Abrir WhatsApp colilla
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {previewError && <p className="mt-2 text-xs text-red-600">{previewError}</p>}
            </div>
          )}
        </div>

      </div>

      {previewColillas && (
        <ColillaPreviewModal
          imprimirUrl={imprimirUrl}
          pdfUrl={pdfUrl}
          cantidad={filtradas.length}
          onClose={() => setPreviewColillas(false)}
        />
      )}

      {preview && (
        <EmailPreviewModal
          to={preview.to}
          note="Colilla PDF adjunta al enviar."
          initialSubject={preview.subject}
          initialText={preview.text}
          html={preview.html}
          sending={enviando}
          error={previewError}
          onConfirm={confirmarEmail}
          onCancel={() => {
            setPreview(null);
            setPreviewError(null);
          }}
        />
      )}
    </>
  );
}
