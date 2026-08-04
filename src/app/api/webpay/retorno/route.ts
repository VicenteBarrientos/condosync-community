import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { confirmarTransaccionWebpay } from "@/lib/webpay";

function baseUrl(): string {
  return (process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "");
}

/**
 * Webpay redirige de vuelta con un POST tras el pago. Puede venir con token_ws (el
 * comprador completó el pago, aprobado o rechazado) o con TBK_TOKEN (canceló o se le
 * acabó el tiempo antes de pagar) — ver documentación de Transbank.
 */
export async function POST(request: Request) {
  const form = await request.formData();
  const tokenWs = form.get("token_ws")?.toString();

  if (!tokenWs) {
    // Comprador canceló o se venció el token: no hay nada que confirmar.
    return Response.redirect(`${baseUrl()}/pagos/resultado?status=rejected`, 303);
  }

  try {
    const resultado = await confirmarTransaccionWebpay(tokenWs);

    if (resultado.aprobado && resultado.buyOrder) {
      const cobro = await prisma.cobro.findUnique({
        where: { id: resultado.buyOrder },
        select: { id: true, estado: true, monto: true, gastoComunId: true, gastoComun: { select: { condominioId: true } } },
      });
      // El monto del Cobro puede haber cambiado (el admin corrigió el gasto) entre que se creó
      // la transacción Webpay y que el comprador la confirmó — sin este chequeo, un pago
      // autorizado por un monto viejo/menor marcaría como PAGADO COMPLETO un cobro más caro.
      if (cobro && cobro.estado !== "PAGADO" && resultado.monto != null && Math.round(resultado.monto) === cobro.monto) {
        await prisma.cobro.update({ where: { id: cobro.id }, data: { estado: "PAGADO", fechaPago: new Date() } });
        revalidatePath(`/edificios/${cobro.gastoComun.condominioId}/cobro/${cobro.gastoComunId}`);
        revalidatePath(`/edificios/${cobro.gastoComun.condominioId}`);
      } else if (cobro && cobro.estado !== "PAGADO") {
        console.error(
          `Webpay: monto autorizado (${resultado.monto}) no coincide con el cobro ${cobro.id} (${cobro.monto}). No se marca como pagado — requiere revisión manual.`
        );
      }
    }

    return Response.redirect(`${baseUrl()}/pagos/resultado?status=${resultado.aprobado ? "approved" : "rejected"}`, 303);
  } catch (e) {
    console.error("Error confirmando transacción Webpay:", e);
    return Response.redirect(`${baseUrl()}/pagos/resultado?status=rejected`, 303);
  }
}
