"use server";

import { prisma } from "@/lib/prisma";
import { requireResidente } from "@/lib/residente-session";
import { mercadoPagoConfigurado, crearPreferenciaPago } from "@/lib/mercadopago";
import { crearTransaccionWebpay } from "@/lib/webpay";
import { nombreMes } from "@/lib/utils";

/** Carga un cobro pendiente validando propiedad, compartido por los distintos medios de pago. */
async function cargarCobroParaPago(cobroId: string, unidadId: string) {
  const cobro = await prisma.cobro.findFirst({
    where: { id: cobroId, unidadId },
    select: {
      id: true,
      monto: true,
      estado: true,
      unidad: { select: { numero: true } },
      gastoComun: { select: { mes: true, anio: true, condominio: { select: { nombre: true } } } },
    },
  });
  if (!cobro) return { error: "No encontramos el cobro o no tienes permiso." } as const;
  if (cobro.estado === "PAGADO") return { error: "Este cobro ya está pagado." } as const;
  if (cobro.monto <= 0) return { error: "El monto de este cobro no es válido para pagar en línea." } as const;
  return { cobro } as const;
}

/**
 * Genera un link de pago (Mercado Pago Checkout Pro) para un Cobro pendiente.
 * Solo el residente autenticado de la unidad puede crear la preferencia.
 */
export async function crearLinkPago(cobroId: string): Promise<{ ok: boolean; url?: string; error?: string }> {
  const residente = await requireResidente();
  if (residente.unidad.condominio.esDemo) {
    return { ok: false, error: "Los pagos externos están desactivados en modo demo." };
  }

  if (!mercadoPagoConfigurado()) {
    return { ok: false, error: "El pago en línea no está configurado todavía." };
  }

  const resultado = await cargarCobroParaPago(cobroId, residente.unidad.id);
  if ("error" in resultado) return { ok: false, error: resultado.error };
  const { cobro } = resultado;

  const descripcion = `Gastos comunes ${nombreMes(cobro.gastoComun.mes)} ${cobro.gastoComun.anio} — Unidad ${cobro.unidad.numero} — ${cobro.gastoComun.condominio.nombre}`;

  try {
    const url = await crearPreferenciaPago({ cobroId: cobro.id, monto: cobro.monto, descripcion });
    return { ok: true, url };
  } catch (e) {
    console.error("Error creando preferencia de Mercado Pago:", e);
    return { ok: false, error: "No pudimos generar el link de pago. Intenta de nuevo." };
  }
}

/**
 * Crea una transacción Webpay Plus para un Cobro pendiente. A diferencia de Mercado Pago,
 * Webpay exige redirigir con un POST (token_ws) a la url devuelta, así que el cliente debe
 * navegar a /pagos/webpay/iniciar con el token y la url para completar la redirección.
 */
export async function crearPagoWebpay(cobroId: string): Promise<{ ok: boolean; token?: string; url?: string; error?: string }> {
  const residente = await requireResidente();
  if (residente.unidad.condominio.esDemo) {
    return { ok: false, error: "Los pagos externos están desactivados en modo demo." };
  }

  const resultado = await cargarCobroParaPago(cobroId, residente.unidad.id);
  if ("error" in resultado) return { ok: false, error: resultado.error };
  const { cobro } = resultado;

  try {
    const { token, url } = await crearTransaccionWebpay({ cobroId: cobro.id, monto: cobro.monto });
    return { ok: true, token, url };
  } catch (e) {
    console.error("Error creando transacción Webpay:", e);
    return { ok: false, error: "No pudimos iniciar el pago con Webpay. Intenta de nuevo." };
  }
}
