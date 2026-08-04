import { MercadoPagoConfig, Preference, Payment } from "mercadopago";

/** Base pública del sitio, para construir back_urls y notification_url absolutas. */
function baseUrl(): string {
  return (process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "");
}

export function mercadoPagoConfigurado(): boolean {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN);
}

/** Secreto de firma del webhook (opcional). Si no está, el webhook igual valida
 *  re-consultando el pago por API en vez de confiar en el cuerpo recibido. */
export function mercadoPagoWebhookSecret(): string | null {
  return process.env.MERCADOPAGO_WEBHOOK_SECRET ?? null;
}

function cliente(): MercadoPagoConfig {
  return new MercadoPagoConfig({ accessToken: process.env.MERCADOPAGO_ACCESS_TOKEN! });
}

/**
 * Crea una preferencia de pago (Checkout Pro) para un Cobro y devuelve el link al que
 * hay que redirigir al residente. external_reference = cobroId: así el webhook sabe
 * qué Cobro marcar como pagado cuando llegue la notificación.
 */
export async function crearPreferenciaPago(args: {
  cobroId: string;
  monto: number; // CLP, entero
  descripcion: string;
}): Promise<string> {
  const preference = new Preference(cliente());
  const base = baseUrl();
  // Mercado Pago exige https en las back_urls para poder usar auto_return (redirección
  // automática al aprobar). En dev local (http://localhost) lo omitimos: el comprador
  // ve un botón "Volver al sitio" en vez de que lo redirija solo — funcional igual.
  const esHttps = base.startsWith("https://");

  const res = await preference.create({
    body: {
      items: [
        {
          id: args.cobroId,
          title: args.descripcion,
          quantity: 1,
          currency_id: "CLP",
          unit_price: args.monto,
        },
      ],
      external_reference: args.cobroId,
      back_urls: {
        success: `${base}/pagos/resultado?cobro=${args.cobroId}`,
        pending: `${base}/pagos/resultado?cobro=${args.cobroId}`,
        failure: `${base}/pagos/resultado?cobro=${args.cobroId}`,
      },
      ...(esHttps ? { auto_return: "approved" as const } : {}),
      notification_url: `${base}/api/mercadopago/webhook`,
    },
  });

  const url = res.init_point;
  if (!url) throw new Error("Mercado Pago no devolvió un link de pago.");
  return url;
}

/** Re-consulta un pago por su id directo a la API de Mercado Pago (nunca confiar en el body del webhook). */
export async function consultarPago(
  paymentId: string
): Promise<{ status: string | null; externalReference: string | null; montoPagado: number | null }> {
  const payment = new Payment(cliente());
  const res = await payment.get({ id: paymentId });
  return {
    status: res.status ?? null,
    externalReference: res.external_reference ?? null,
    // transaction_amount es lo que Mercado Pago realmente cobró — puede venir como float
    // aunque el monto se haya creado como Int CLP; el llamador redondea antes de comparar.
    montoPagado: typeof res.transaction_amount === "number" ? res.transaction_amount : null,
  };
}
