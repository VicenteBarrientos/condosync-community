import { WebhookSignatureValidator, InvalidWebhookSignatureError } from "mercadopago";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { consultarPago, mercadoPagoWebhookSecret } from "@/lib/mercadopago";

/**
 * Webhook de Mercado Pago: avisa que un pago cambió de estado. NUNCA se confía en el
 * cuerpo de la notificación (cualquiera podría hacer un POST fabricado) — siempre se
 * vuelve a consultar el pago directo a la API de Mercado Pago con nuestro access token
 * antes de marcar algo como pagado. Si hay un secreto de firma configurado, además se
 * valida la firma (defensa en profundidad).
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const body = await request.json().catch(() => null);

  const secret = mercadoPagoWebhookSecret();
  if (secret) {
    try {
      WebhookSignatureValidator.validate({
        xSignature: request.headers.get("x-signature"),
        xRequestId: request.headers.get("x-request-id"),
        dataId: url.searchParams.get("data.id") ?? body?.data?.id ?? null,
        secret,
      });
    } catch (e) {
      if (e instanceof InvalidWebhookSignatureError) {
        console.error("Webhook Mercado Pago: firma inválida:", e.reason);
        return new Response("Firma inválida.", { status: 401 });
      }
      throw e;
    }
  }

  const tipo = body?.type ?? url.searchParams.get("type");
  const paymentId = body?.data?.id ?? url.searchParams.get("data.id");

  if (tipo !== "payment" || !paymentId) {
    return new Response("ok", { status: 200 }); // otros tipos de notificación: los ignoramos
  }

  try {
    const { status, externalReference, montoPagado } = await consultarPago(String(paymentId));
    if (status !== "approved" || !externalReference) {
      return new Response("ok", { status: 200 });
    }

    const cobro = await prisma.cobro.findUnique({
      where: { id: externalReference },
      select: { id: true, estado: true, monto: true, gastoComunId: true, gastoComun: { select: { condominioId: true } } },
    });
    if (!cobro || cobro.estado === "PAGADO") {
      return new Response("ok", { status: 200 }); // no existe, o ya estaba pagado (idempotente)
    }

    // El monto del Cobro puede haber cambiado (el admin corrigió el gasto) entre que se generó
    // el link de pago y que el residente lo pagó — sin este chequeo, un pago aprobado por un
    // monto viejo/menor marcaría como PAGADO COMPLETO un cobro que en realidad quedó más caro.
    if (montoPagado == null || Math.round(montoPagado) !== cobro.monto) {
      console.error(
        `Webhook Mercado Pago: monto pagado (${montoPagado}) no coincide con el cobro ${cobro.id} (${cobro.monto}). No se marca como pagado — requiere revisión manual.`
      );
      return new Response("ok", { status: 200 });
    }

    await prisma.cobro.update({
      where: { id: cobro.id },
      data: { estado: "PAGADO", fechaPago: new Date() },
    });

    revalidatePath(`/edificios/${cobro.gastoComun.condominioId}/cobro/${cobro.gastoComunId}`);
    revalidatePath(`/edificios/${cobro.gastoComun.condominioId}`);
    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("Error procesando webhook de Mercado Pago:", e);
    // 200 igual: si devolvemos error, Mercado Pago reintenta indefinidamente un caso que
    // probablemente vuelva a fallar igual (ej. pago de prueba en un ambiente sin ese pago).
    return new Response("error interno, no reintentar", { status: 200 });
  }
}
