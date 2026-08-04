import type { Metadata } from "next";
import { BrandBackground } from "@/components/brand-background";

export const metadata: Metadata = {
  title: "Revisa tu correo",
  robots: { index: false, follow: false },
};

export default function VerificarPage() {
  return (
    <BrandBackground>
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <p className="text-3xl">📬</p>
          <h1 className="mt-3 text-lg font-semibold text-gray-900">Revisa tu correo</h1>
          <p className="mt-2 text-sm text-gray-500">
            Te enviamos un link de acceso. Ábrelo desde el mismo navegador donde partiste el ingreso.
          </p>
          <p className="mt-4 text-xs text-gray-400">El link vence en 30 minutos y solo sirve una vez.</p>
        </div>
      </div>
    </BrandBackground>
  );
}
