/**
 * Lógica de reconciliación del webhook de LedgerMail, separada del route handler
 * para poder testearla sin tocar Prisma/DB real (ver tests/ledgermail-webhook.test.ts).
 * El route handler solo arma las `DependenciasReconciliacion` con llamadas reales a
 * Prisma y traduce el `ResultadoReconciliacion` a una respuesta HTTP.
 */

export interface NotificacionLedgerMail {
  amount: number;
  senderName: string;
  receiverAccount: string;
  transactionId: string;
  reference?: string | null;
  receivedAt?: string | null;
}

export interface MapeoUnidad {
  unidadId: string;
  numeroUnidad: string;
  condominioId: string;
}

export interface CobroPendiente {
  id: string;
  monto: number;
  gastoComunId: string;
  mes: number;
  anio: number;
}

export interface DependenciasReconciliacion {
  /** Busca un Cobro ya PAGADO con esta referencia dentro del condominio resuelto. */
  buscarCobroYaReconciliadoPorReferencia(
    reference: string,
    condominioId: string
  ): Promise<{ id: string } | null>;
  /** Resuelve el remitente solo dentro de la cuenta bancaria receptora indicada. */
  buscarMapeoPorSender(senderName: string, receiverAccount: string): Promise<MapeoUnidad | null>;
  buscarCobroPendienteMasAntiguo(unidadId: string): Promise<CobroPendiente | null>;
  /**
   * Marca el cobro como PAGADO, condicionado a que siga PENDIENTE (guarda contra la carrera
   * de dos transferencias reales llegando casi al mismo tiempo). Devuelve `false` si el cobro
   * ya no estaba PENDIENTE (alguien más lo marcó primero) y `true` si el update aplicó.
   */
  marcarCobroPagado(
    cobroId: string,
    datos: { fechaPago: Date; referenciaPago: string }
  ): Promise<boolean>;
}

export type ResultadoReconciliacion =
  | {
      tipo: "reconciliado";
      cobroId: string;
      unidadId: string;
      numeroUnidad: string;
      condominioId: string;
      gastoComunId: string;
    }
  | { tipo: "sin_cuenta_destino" }
  | { tipo: "sin_mapeo" }
  | { tipo: "sin_cobros_pendientes"; unidadId: string; numeroUnidad: string }
  | { tipo: "referencia_duplicada"; cobroId: string }
  | { tipo: "monto_no_coincide"; cobroId: string; montoEsperado: number; montoRecibido: number }
  | { tipo: "carrera_perdida"; cobroId: string };

/** Margen por defecto (CLP) para diferencias de redondeo bancario si no hay override por env. */
export const TOLERANCIA_MONTO_CLP_DEFAULT = 100;

export function resolverToleranciaMontoClp(envValue: string | undefined): number {
  if (envValue === undefined) return TOLERANCIA_MONTO_CLP_DEFAULT;
  const parsed = Number(envValue);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : TOLERANCIA_MONTO_CLP_DEFAULT;
}

export function montoCoincide(montoRecibido: number, montoEsperado: number, toleranciaClp: number): boolean {
  return Math.abs(montoRecibido - montoEsperado) <= toleranciaClp;
}

/** Compara cuentas ignorando espacios, guiones, puntos y otros separadores visuales. */
export function normalizarCuentaBancaria(value: string | null | undefined): string | null {
  const normalizada = value?.replace(/\D/g, "") ?? "";
  return normalizada.length > 0 ? normalizada : null;
}

/** Clave estable para aprender remitentes sin depender de mayúsculas ni tildes. */
export function normalizarRemitente(value: string | null | undefined): string | null {
  const normalizado = value
    ?.normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
  return normalizado ? normalizado.slice(0, 200) : null;
}

/** ID estable y acotado, compartido por webhook, polling, locks y persistencia. */
export function normalizarIdTransaccionLedgerMail(value: string | null | undefined): string | null {
  const normalizado = value?.trim() ?? "";
  return normalizado ? normalizado.slice(0, 200) : null;
}

export function referenciaLedgerMail(value: string | null | undefined): string | null {
  const id = normalizarIdTransaccionLedgerMail(value);
  return id ? `LM-${id}` : null;
}

export async function reconciliarNotificacionLedgerMail(
  notificacion: NotificacionLedgerMail,
  deps: DependenciasReconciliacion,
  toleranciaMontoClp: number = TOLERANCIA_MONTO_CLP_DEFAULT
): Promise<ResultadoReconciliacion> {
  const { amount, senderName, receiverAccount, transactionId } = notificacion;
  const cuentaDestino = normalizarCuentaBancaria(receiverAccount);
  if (!cuentaDestino) {
    return { tipo: "sin_cuenta_destino" };
  }

  const remitente = normalizarRemitente(senderName);
  if (!remitente) {
    return { tipo: "sin_mapeo" };
  }

  // La clave idempotente siempre viene del ID estable del evento de LedgerMail. La glosa o
  // referencia bancaria es texto humano y puede repetirse en transferencias legítimas.
  const referenciaEfectiva = referenciaLedgerMail(transactionId);
  if (!referenciaEfectiva) return { tipo: "sin_mapeo" };

  const mapeo = await deps.buscarMapeoPorSender(remitente, cuentaDestino);
  if (!mapeo) {
    return { tipo: "sin_mapeo" };
  }

  const yaReconciliado = await deps.buscarCobroYaReconciliadoPorReferencia(
    referenciaEfectiva,
    mapeo.condominioId
  );
  if (yaReconciliado) {
    return { tipo: "referencia_duplicada", cobroId: yaReconciliado.id };
  }

  const cobro = await deps.buscarCobroPendienteMasAntiguo(mapeo.unidadId);
  if (!cobro) {
    return { tipo: "sin_cobros_pendientes", unidadId: mapeo.unidadId, numeroUnidad: mapeo.numeroUnidad };
  }

  if (!montoCoincide(amount, cobro.monto, toleranciaMontoClp)) {
    return {
      tipo: "monto_no_coincide",
      cobroId: cobro.id,
      montoEsperado: cobro.monto,
      montoRecibido: amount,
    };
  }

  const fechaPago = notificacion.receivedAt ? new Date(notificacion.receivedAt) : new Date();
  const marcado = await deps.marcarCobroPagado(cobro.id, { fechaPago, referenciaPago: referenciaEfectiva });

  if (!marcado) {
    return { tipo: "carrera_perdida", cobroId: cobro.id };
  }

  return {
    tipo: "reconciliado",
    cobroId: cobro.id,
    unidadId: mapeo.unidadId,
    numeroUnidad: mapeo.numeroUnidad,
    condominioId: mapeo.condominioId,
    gastoComunId: cobro.gastoComunId,
  };
}
