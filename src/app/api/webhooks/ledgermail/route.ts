import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  normalizarCuentaBancaria,
  normalizarIdTransaccionLedgerMail,
  normalizarRemitente,
  referenciaLedgerMail,
  reconciliarNotificacionLedgerMail,
  resolverToleranciaMontoClp,
  type DependenciasReconciliacion,
  type NotificacionLedgerMail,
} from "@/lib/ledgermail-webhook";
import { condominioIdPorCuentaVinculada, cuentaLedgerMailVinculada } from "@/lib/ledgermail-config";

export const runtime = "nodejs";

function tokenValido(recibido: string | null, esperado: string): boolean {
  if (!recibido) return false;
  const actual = Buffer.from(recibido);
  const esperadoBuffer = Buffer.from(esperado);
  return actual.length === esperadoBuffer.length && timingSafeEqual(actual, esperadoBuffer);
}

function parsearNotificacion(value: unknown): NotificacionLedgerMail | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const amount = raw.amount;
  const senderName = typeof raw.senderName === "string" ? raw.senderName.trim() : "";
  const receiverAccount = typeof raw.receiverAccount === "string" ? raw.receiverAccount.trim() : "";
  const transactionIdRaw = raw.transactionId ?? raw.id;
  const transactionId =
    typeof transactionIdRaw === "string" ? normalizarIdTransaccionLedgerMail(transactionIdRaw) : null;
  const currency = typeof raw.currency === "string" ? raw.currency.toUpperCase() : "";
  const reference = typeof raw.reference === "string" ? raw.reference.trim().slice(0, 200) : null;
  const receivedAt = typeof raw.receivedAt === "string" ? raw.receivedAt : null;

  if (!Number.isSafeInteger(amount) || (amount as number) <= 0) return null;
  if (!senderName || senderName.length > 200) return null;
  if (!transactionId || currency !== "CLP") return null;
  if (!normalizarCuentaBancaria(receiverAccount)) return null;
  if (receivedAt && Number.isNaN(Date.parse(receivedAt))) return null;

  return {
    amount: amount as number,
    senderName,
    receiverAccount,
    transactionId,
    reference,
    receivedAt,
  };
}

/** Recibe transferencias LedgerMail y concilia solo dentro de su cuenta bancaria destino. */
export async function POST(request: Request) {
  const secret = process.env.LEDGERMAIL_WEBHOOK_SECRET;
  if (!secret) {
    console.error("LedgerMail webhook rechazado: falta configuración.");
    return NextResponse.json({ error: "Webhook no configurado." }, { status: 503 });
  }

  if (!tokenValido(request.headers.get("X-LedgerMail-Token"), secret)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const notificacion = parsearNotificacion(await request.json().catch(() => null));
  if (!notificacion) {
    return NextResponse.json({ error: "Notificación inválida." }, { status: 400 });
  }

  try {
    const condominioIdBloqueo = condominioIdPorCuentaVinculada(
      process.env.LEDGERMAIL_ACCOUNT_BINDINGS,
      notificacion.receiverAccount
    );
    if (!condominioIdBloqueo) {
      return NextResponse.json({ success: false, status: "revision_manual" }, { status: 202 });
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const referenciaIdempotente = referenciaLedgerMail(notificacion.transactionId);
      if (!referenciaIdempotente) throw new Error("ID de transacción LedgerMail inválido.");
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${condominioIdBloqueo}), hashtext(${referenciaIdempotente}))`;

      const deps: DependenciasReconciliacion = {
      async buscarCobroYaReconciliadoPorReferencia(reference, condominioId) {
        return tx.cobro.findFirst({
          where: {
            referenciaPago: reference,
            estado: "PAGADO",
            gastoComun: { condominioId },
          },
          select: { id: true },
        });
      },

      async buscarMapeoPorSender(senderName, receiverAccount) {
        const condominioId = condominioIdPorCuentaVinculada(
          process.env.LEDGERMAIL_ACCOUNT_BINDINGS,
          receiverAccount
        );
        if (!condominioId) return null;
        const condominio = await tx.condominio.findUnique({
          where: { id: condominioId },
          select: { numeroCuenta: true, esDemo: true },
        });
        if (
          !condominio ||
          condominio.esDemo ||
          !cuentaLedgerMailVinculada(
            process.env.LEDGERMAIL_ACCOUNT_BINDINGS,
            condominioId,
            condominio.numeroCuenta
          )
        ) {
          return null;
        }
        const mappings = await tx.historialConciliacion.findMany({
          where: { condominioId },
          include: { unidad: { select: { id: true, numero: true, condominioId: true } } },
        });
        const candidatos = mappings.filter((item) => normalizarRemitente(item.senderName) === senderName);
        const unidades = new Set(candidatos.map((item) => item.unidad.id));
        if (unidades.size !== 1) return null;
        const mapping = candidatos[0];
        if (!mapping || mapping.unidad.condominioId !== condominioId) return null;

        return {
          unidadId: mapping.unidad.id,
          numeroUnidad: mapping.unidad.numero,
          condominioId,
        };
      },

      async buscarCobroPendienteMasAntiguo(unidadId) {
        const cobro = await tx.cobro.findFirst({
          where: { unidadId, estado: "PENDIENTE" },
          include: { gastoComun: { select: { id: true, mes: true, anio: true } } },
          orderBy: [{ gastoComun: { anio: "asc" } }, { gastoComun: { mes: "asc" } }],
        });
        if (!cobro) return null;
        return {
          id: cobro.id,
          monto: cobro.monto,
          gastoComunId: cobro.gastoComun.id,
          mes: cobro.gastoComun.mes,
          anio: cobro.gastoComun.anio,
        };
      },

      async marcarCobroPagado(cobroId, datos) {
        const { count } = await tx.cobro.updateMany({
          where: { id: cobroId, estado: "PENDIENTE" },
          data: {
            estado: "PAGADO",
            fechaPago: datos.fechaPago,
            metodoPago: "TEF",
            referenciaPago: datos.referenciaPago,
          },
        });
        return count === 1;
      },
      };

      const tolerancia = resolverToleranciaMontoClp(process.env.LEDGERMAIL_TOLERANCIA_MONTO_CLP);
      return reconciliarNotificacionLedgerMail(notificacion, deps, tolerancia);
    });

    if (resultado.tipo === "reconciliado") {
      revalidatePath(`/edificios/${resultado.condominioId}`);
      revalidatePath(`/edificios/${resultado.condominioId}/cobro/${resultado.gastoComunId}`);
      return NextResponse.json({ success: true, status: "reconciliado" });
    }

    if (resultado.tipo === "referencia_duplicada") {
      return NextResponse.json({ success: true, status: "ya_procesado" });
    }

    if (resultado.tipo === "carrera_perdida") {
      return NextResponse.json(
        { success: false, status: "reintentar" },
        { status: 503, headers: { "Retry-After": "1" } }
      );
    }

    return NextResponse.json({ success: false, status: "revision_manual" }, { status: 202 });
  } catch (error) {
    console.error("Falló el procesamiento del webhook LedgerMail.", error instanceof Error ? error.name : "Error");
    return NextResponse.json({ error: "Error interno." }, { status: 500 });
  }
}
