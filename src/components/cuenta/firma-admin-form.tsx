"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  eliminarFirmaAdmin,
  setFirmaAutoColilla,
  subirFirmaAdmin,
} from "@/lib/actions/firma-admin";
import { initialFormState } from "@/lib/actions/types";

export function FirmaAdminForm({
  firmaUrl,
  firmaAutoColilla,
  esDemo,
}: {
  firmaUrl: string | null;
  firmaAutoColilla: boolean;
  esDemo: boolean;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [uploadState, uploadAction, uploading] = useActionState(subirFirmaAdmin, initialFormState);
  const [autoState, autoAction, autoPending] = useActionState(
    async (_prev: typeof initialFormState, fd: FormData) => setFirmaAutoColilla(fd),
    initialFormState
  );
  const [delState, delAction, deleting] = useActionState(
    async () => eliminarFirmaAdmin(),
    initialFormState
  );

  const mostrada = preview ?? firmaUrl ?? "/firma-demo.png";
  const esDemoVisual = !firmaUrl && !preview;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-gray-900">Firma en colillas</h2>
        <p className="mt-1 text-sm text-gray-500">
          Se imprime en el pie de la colilla de gasto común (PDF e impresión). PNG con fondo
          transparente queda mejor.
        </p>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex h-28 w-full max-w-xs items-center justify-center rounded-lg border border-dashed border-gray-300 bg-slate-50 px-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mostrada} alt="Vista previa de firma" className="max-h-24 max-w-full object-contain" />
          </div>
          <div className="text-xs text-gray-400">
            {esDemoVisual ? (
              <p>
                Mostrando <span className="font-medium text-gray-600">firma demo</span> hasta que
                subas la tuya.
              </p>
            ) : (
              <p>Firma guardada en tu cuenta.</p>
            )}
          </div>
        </div>

        {esDemo ? (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Estás en modo demo: podés ver cómo se ve, pero la firma solo se guarda con tu cuenta real.
          </p>
        ) : (
          <form action={uploadAction} className="mt-4 space-y-3">
            <label className="block text-sm font-medium text-gray-700">
              Subir firma
              <input
                type="file"
                name="archivo"
                accept="image/png,image/jpeg"
                className="mt-1 block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-blue-700 hover:file:bg-blue-100"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setPreview(URL.createObjectURL(f));
                  else setPreview(null);
                }}
              />
            </label>
            <Button type="submit" disabled={uploading}>
              {uploading ? "Subiendo…" : "Guardar firma"}
            </Button>
            {uploadState.error && <p className="text-sm text-red-600">{uploadState.error}</p>}
            {uploadState.ok && <p className="text-sm text-emerald-700">Firma actualizada.</p>}
          </form>
        )}

        {firmaUrl && !esDemo && (
          <form action={delAction} className="mt-3">
            <Button type="submit" variant="ghost" size="sm" disabled={deleting}>
              {deleting ? "Quitando…" : "Quitar mi firma (usar demo)"}
            </Button>
            {delState.error && <p className="mt-1 text-sm text-red-600">{delState.error}</p>}
          </form>
        )}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-gray-900">Inserción automática</h2>
        <p className="mt-1 text-sm text-gray-500">
          Si está activo, la firma se agrega sola al generar o imprimir colillas. Si lo desactivás,
          queda solo la línea para firmar a mano.
        </p>

        {esDemo ? (
          <p className="mt-3 text-xs text-amber-800">Preferencia no editable en modo demo (queda activa).</p>
        ) : (
          <form action={autoAction} className="mt-4 flex flex-wrap items-center gap-3">
            <input type="hidden" name="firmaAutoColilla" value={firmaAutoColilla ? "0" : "1"} />
            <button
              type="submit"
              disabled={autoPending}
              role="switch"
              aria-checked={firmaAutoColilla}
              className={`relative h-7 w-12 rounded-full transition ${
                firmaAutoColilla ? "bg-blue-600" : "bg-gray-300"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition ${
                  firmaAutoColilla ? "translate-x-5" : ""
                }`}
              />
            </button>
            <span className="text-sm text-gray-700">
              {firmaAutoColilla ? "Auto-agregar firma: activado" : "Auto-agregar firma: desactivado"}
            </span>
            {autoState.error && <p className="w-full text-sm text-red-600">{autoState.error}</p>}
          </form>
        )}
      </div>
    </div>
  );
}
