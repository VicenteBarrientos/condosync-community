import type { Metadata } from "next";
import { AutoSubmitWebpay } from "./auto-submit";
import { BrandBackground } from "@/components/brand-background";
import { urlWebpayPermitida } from "@/lib/webpay";

export const metadata: Metadata = { title: "Redirigiendo a Webpay — CondoSync" };

/**
 * Webpay Plus no funciona con un simple link (como Mercado Pago): exige que el navegador
 * haga un POST con el campo token_ws a la url que devolvió la transacción. Esta página solo
 * arma ese formulario y lo envía automáticamente.
 */
export default async function IniciarWebpayPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; url?: string }>;
}) {
  const { token, url } = await searchParams;
  const urlSegura = url ? urlWebpayPermitida(url) : null;
  const tokenValido = Boolean(token && token.length <= 1024 && !/[\u0000-\u001f\u007f]/.test(token));

  if (!tokenValido || !token || !urlSegura) {
    return (
      <BrandBackground>
        <div className="flex min-h-screen items-center justify-center px-4">
          <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
            <p className="text-3xl">⚠️</p>
            <h1 className="mt-3 text-lg font-semibold text-gray-900">No pudimos iniciar el pago</h1>
            <p className="mt-2 text-sm text-gray-500">Vuelve a intentarlo desde el botón de pago.</p>
          </div>
        </div>
      </BrandBackground>
    );
  }

  return (
    <BrandBackground>
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <p className="text-3xl">🏦</p>
          <h1 className="mt-3 text-lg font-semibold text-gray-900">Redirigiendo a Webpay…</h1>
          <p className="mt-2 text-sm text-gray-500">Espera un momento, no cierres esta ventana.</p>
        </div>
        <AutoSubmitWebpay url={urlSegura} token={token} />
      </div>
    </BrandBackground>
  );
}
