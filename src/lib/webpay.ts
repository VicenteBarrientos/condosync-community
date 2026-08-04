import { WebpayPlus, Options, Environment, IntegrationApiKeys, IntegrationCommerceCodes } from "transbank-sdk";

const HOSTS_WEBPAY = new Set(["webpay3g.transbank.cl", "webpay3gint.transbank.cl"]);

/** Impide usar la pantalla intermedia de CondoSync como redirect/form-post abierto. */
export function urlWebpayPermitida(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !HOSTS_WEBPAY.has(url.hostname) ||
      url.username ||
      url.password ||
      url.port
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

/** Base pública del sitio, para construir la URL de retorno absoluta. */
function baseUrl(): string {
  return (process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "");
}

/**
 * Webpay siempre está "configurado" en el sentido de que hay credenciales de prueba
 * públicas de Transbank para el ambiente de integración — sirve para probar el flujo
 * completo sin necesidad de una cuenta de comercio real. Si el operador configura las
 * credenciales de producción, se usan esas en vez de las de prueba.
 */
function opciones(): Options {
  const commerceCode = process.env.TRANSBANK_COMMERCE_CODE;
  const apiKey = process.env.TRANSBANK_API_KEY;
  if (commerceCode && apiKey) {
    return new Options(commerceCode, apiKey, Environment.Production);
  }
  return new Options(IntegrationCommerceCodes.WEBPAY_PLUS, IntegrationApiKeys.WEBPAY, Environment.Integration);
}

/** True si Webpay está en modo producción (credenciales propias configuradas). */
export function webpayEsProduccion(): boolean {
  return Boolean(process.env.TRANSBANK_COMMERCE_CODE && process.env.TRANSBANK_API_KEY);
}

/**
 * Crea una transacción Webpay Plus para un Cobro. Webpay Plus exige redirigir al
 * comprador con un POST (formulario con token_ws) a la url devuelta — no es un simple
 * link como Mercado Pago, por eso el flujo pasa por /pagos/webpay/iniciar.
 */
export async function crearTransaccionWebpay(args: {
  cobroId: string; // se usa como buy_order (cuid: ~25 chars, cabe en el límite de 26)
  monto: number; // CLP, entero
}): Promise<{ token: string; url: string }> {
  const tx = new WebpayPlus.Transaction(opciones());
  const sessionId = `sesion-${Date.now()}`;
  const returnUrl = `${baseUrl()}/api/webpay/retorno`;
  const res = await tx.create(args.cobroId, sessionId, Math.round(args.monto), returnUrl);
  return { token: res.token, url: res.url };
}

export type ResultadoWebpay = {
  aprobado: boolean;
  buyOrder: string | null;
  monto: number | null;
};

/** Confirma (commit) una transacción Webpay ya autorizada por el comprador. */
export async function confirmarTransaccionWebpay(token: string): Promise<ResultadoWebpay> {
  const tx = new WebpayPlus.Transaction(opciones());
  const res = await tx.commit(token);
  const aprobado = res.status === "AUTHORIZED" && res.response_code === 0;
  return { aprobado, buyOrder: res.buy_order ?? null, monto: res.amount ?? null };
}
