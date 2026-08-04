import type { Metadata } from "next";
import { BrandBackground } from "@/components/brand-background";

export const metadata: Metadata = { title: "Resultado del pago — CondoSync" };

const MENSAJES: Record<string, { icono: string; titulo: string; detalle: string }> = {
  approved: {
    icono: "✅",
    titulo: "¡Pago recibido!",
    detalle: "Gracias, tu pago fue aprobado. El administrador verá el cobro actualizado en unos momentos.",
  },
  pending: {
    icono: "⏳",
    titulo: "Pago en proceso",
    detalle: "Tu pago está siendo procesado (algunos medios, como transferencias, demoran un poco más). Te avisaremos cuando se confirme.",
  },
  in_process: {
    icono: "⏳",
    titulo: "Pago en proceso",
    detalle: "Tu pago está siendo procesado. Te avisaremos cuando se confirme.",
  },
  rejected: {
    icono: "✗",
    titulo: "El pago no se pudo completar",
    detalle: "Intenta de nuevo con otro medio de pago, o contacta a la administración para coordinar el pago.",
  },
};

export default async function ResultadoPagoPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; collection_status?: string }>;
}) {
  const { status, collection_status } = await searchParams;
  const clave = status ?? collection_status ?? "pending";
  const info = MENSAJES[clave] ?? MENSAJES.pending;

  return (
    <BrandBackground>
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <p className="text-4xl">{info.icono}</p>
          <h1 className="mt-3 text-xl font-bold text-gray-900">{info.titulo}</h1>
          <p className="mt-2 text-sm text-gray-500">{info.detalle}</p>
          <p className="mt-6 text-xs text-gray-400">Ya puedes cerrar esta ventana.</p>
        </div>
      </div>
    </BrandBackground>
  );
}
