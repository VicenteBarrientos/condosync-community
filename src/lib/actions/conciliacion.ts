"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import {
  normalizarCuentaBancaria,
  normalizarIdTransaccionLedgerMail,
  normalizarRemitente,
  referenciaLedgerMail,
} from "@/lib/ledgermail-webhook";
import { cuentaLedgerMailVinculada } from "@/lib/ledgermail-config";

interface LedgerMailTransaction {
  id: string;
  bank: string;
  transactionType: string;
  amount: number;
  currency: string;
  senderName: string | null;
  senderAccount: string | null;
  receiverAccount: string | null;
  reference: string | null;
  description: string | null;
  confidence: number;
  email: {
    receivedAt: string;
    subject: string;
  };
}

type Transaction = Omit<LedgerMailTransaction, "senderAccount" | "receiverAccount" | "email"> & {
  email: { receivedAt: string };
};

function esLedgerMailTransaction(value: unknown): value is LedgerMailTransaction {
  if (!value || typeof value !== "object") return false;
  const txn = value as Record<string, unknown>;
  const email = txn.email;
  const nullableString = (field: unknown) => field === null || typeof field === "string";
  return (
    typeof txn.id === "string" &&
    normalizarIdTransaccionLedgerMail(txn.id) !== null &&
    typeof txn.bank === "string" &&
    typeof txn.transactionType === "string" &&
    Number.isSafeInteger(txn.amount) &&
    (txn.amount as number) > 0 &&
    typeof txn.currency === "string" &&
    nullableString(txn.senderName) &&
    nullableString(txn.senderAccount) &&
    nullableString(txn.receiverAccount) &&
    nullableString(txn.reference) &&
    nullableString(txn.description) &&
    typeof txn.confidence === "number" &&
    !!email &&
    typeof email === "object" &&
    typeof (email as Record<string, unknown>).receivedAt === "string"
  );
}

function ocultarDatosBancarios(txn: LedgerMailTransaction): Transaction {
  return {
    id: txn.id,
    bank: txn.bank,
    transactionType: txn.transactionType,
    amount: txn.amount,
    currency: txn.currency,
    senderName: txn.senderName,
    reference: txn.reference,
    description: txn.description,
    confidence: txn.confidence,
    email: { receivedAt: txn.email.receivedAt },
  };
}

export interface PropuestaConciliacion {
  transaction: Transaction;
  cobroSugerido: {
    id: string;
    monto: number;
    unidadNumero: string;
    residenteNombre: string;
  } | null;
  scoreMatch: number; // 0 a 100
}

/**
 * Obtiene transacciones desde LedgerMail y busca coincidencias con cobros pendientes.
 */
export async function obtenerPropuestasConciliacion(condominioId: string): Promise<{ ok: boolean; propuestas?: PropuestaConciliacion[]; error?: string }> {
  try {
    const user = await requireUser();

    if (user.esDemo) {
      return { ok: false, error: "La conciliación bancaria no está disponible en la demo." };
    }

    // Validar acceso al condominio
    const condominio = await prisma.condominio.findFirst({
      where: { id: condominioId, userId: user.id },
      select: { id: true, numeroCuenta: true, esDemo: true },
    });
    if (!condominio) {
      return { ok: false, error: "No encontramos el edificio o no tienes permiso." };
    }
    if (condominio.esDemo) {
      return { ok: false, error: "La conciliación bancaria no está disponible en la demo." };
    }

    const cuentaDestino = cuentaLedgerMailVinculada(
      process.env.LEDGERMAIL_ACCOUNT_BINDINGS,
      condominio.id,
      condominio.numeroCuenta
    );
    if (!cuentaDestino) {
      return { ok: false, error: "La cuenta del edificio no está vinculada y verificada en LedgerMail." };
    }

    const apiUrl = process.env.LEDGERMAIL_API_URL;
    const apiToken = process.env.LEDGERMAIL_API_TOKEN;
    if (!apiUrl || !apiToken) {
      return { ok: false, error: "LedgerMail no está configurado." };
    }

    // 1. Obtener pagos de LedgerMail
    const paymentsUrl = new URL(`${apiUrl.replace(/\/$/, "")}/payments`);
    paymentsUrl.searchParams.set("limit", "100");
    paymentsUrl.searchParams.set("receiverAccount", cuentaDestino);
    const res = await fetch(paymentsUrl, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${apiToken}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) {
      return { ok: false, error: "No pudimos conectar con el servicio LedgerMail." };
    }

    const json = (await res.json()) as { data?: unknown };
    const transactions = Array.isArray(json.data) ? json.data.slice(0, 100).filter(esLedgerMailTransaction) : [];

    // Defensa en profundidad: aunque LedgerMail filtre, nunca mezclar otra cuenta receptora.
    const transferencias = transactions
      .filter(
        (t) =>
          t.transactionType === "transfer_received" &&
          t.currency.toUpperCase() === "CLP" &&
          normalizarCuentaBancaria(t.receiverAccount) === cuentaDestino
      )
      .map((t) => {
        const id = normalizarIdTransaccionLedgerMail(t.id)!;
        return { ...t, id, reference: referenciaLedgerMail(id) };
      });

    if (transferencias.length === 0) {
      return { ok: true, propuestas: [] };
    }

    // 2. Obtener referencias ya conciliadas para no duplicar
    const referenciasReconciliadas = await prisma.cobro.findMany({
      where: {
        gastoComun: { condominioId },
        referenciaPago: { not: null },
      },
      select: { referenciaPago: true },
    });
    const setReferencias = new Set(referenciasReconciliadas.map(c => c.referenciaPago));

    // Filtrar transferencias que no hayan sido conciliadas
    const transferenciasNuevas = transferencias.filter((t) => !setReferencias.has(t.reference));

    // 3. Obtener cobros pendientes del condominio
    const cobrosPendientes = await prisma.cobro.findMany({
      where: {
        gastoComun: { condominioId },
        estado: "PENDIENTE",
      },
      include: {
        unidad: {
          include: { residente: true },
        },
      },
    });

    const propuestas: PropuestaConciliacion[] = [];

    // Helper para normalizar nombres
    const normalizarTexto = (txt: string) =>
      txt
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") // quitar acentos
        .replace(/[^a-z0-9\s]/g, "");

    // Cargar historial de conciliación para los remitentes nuevos
    const historialMapas = await prisma.historialConciliacion.findMany({
      where: { condominioId },
    });
    const candidatosHistoricos = new Map<string, Set<string>>();
    for (const historial of historialMapas) {
      const clave = normalizarRemitente(historial.senderName);
      if (!clave) continue;
      const unidades = candidatosHistoricos.get(clave) ?? new Set<string>();
      unidades.add(historial.unidadId);
      candidatosHistoricos.set(clave, unidades);
    }
    const mapRemitenteAUnidad = new Map(
      [...candidatosHistoricos].flatMap(([clave, unidades]) =>
        unidades.size === 1 ? [[clave, [...unidades][0]] as const] : []
      )
    );

    for (const txn of transferenciasNuevas) {
      let mejorCobro: typeof cobrosPendientes[0] | null = null;
      let mejorScore = 0;

      const remitenteNormal = normalizarRemitente(txn.senderName) ?? "";
      const unidadIdHistorica = remitenteNormal ? mapRemitenteAUnidad.get(remitenteNormal) : null;

      // Buscar coincidencia entre los cobros pendientes
      for (const cobro of cobrosPendientes) {
        // La condición base imprescindible es que el monto coincida
        if (cobro.monto !== txn.amount) {
          continue;
        }

        let score = 50; // Base: el monto coincide

        if (unidadIdHistorica && cobro.unidadId === unidadIdHistorica) {
          score = 100; // Coincidencia perfecta basada en historial aprendido
        } else {
          // Analizar coincidencia de Unidad en la descripción o referencia
          const unidadNum = cobro.unidad.numero;
          const descYRef = normalizarTexto(`${txn.description || ""} ${txn.reference || ""}`);

          // Buscar unidad (ej: "depto 102", "102")
          const regexUnidad = new RegExp(`\\b${unidadNum}\\b`);
          if (regexUnidad.test(descYRef) || descYRef.includes(`unidad ${unidadNum}`) || descYRef.includes(`depto ${unidadNum}`) || descYRef.includes(`dpto ${unidadNum}`)) {
            score += 30;
          }

          // Analizar coincidencia del nombre del residente
          if (txn.senderName && cobro.unidad.residente) {
            const senderNorm = normalizarTexto(txn.senderName);
            const resNorm = normalizarTexto(cobro.unidad.residente.nombre);

            const senderWords = senderNorm.split(/\s+/).filter(w => w.length > 2);
            const resWords = resNorm.split(/\s+/).filter(w => w.length > 2);

            // Buscar palabras comunes en los nombres
            const intersect = senderWords.filter(w => resWords.includes(w));
            if (intersect.length > 0) {
              score += 20;
            }
          }
        }

        if (score > mejorScore) {
          mejorScore = score;
          mejorCobro = cobro;
        }
      }

      propuestas.push({
        transaction: ocultarDatosBancarios(txn),
        cobroSugerido: mejorCobro
          ? {
              id: mejorCobro.id,
              monto: mejorCobro.monto,
              unidadNumero: mejorCobro.unidad.numero,
              residenteNombre: mejorCobro.unidad.residente?.nombre || "Sin Residente",
            }
          : null,
        scoreMatch: mejorCobro ? mejorScore : 0,
      });
    }

    return { ok: true, propuestas };
  } catch (error) {
    console.error("No se pudieron obtener propuestas de conciliación.", error instanceof Error ? error.name : "Error");
    return { ok: false, error: "No pudimos calcular las propuestas de conciliación." };
  }
}

/**
 * Concilia un cobro de forma manual/guiada con una transferencia bancaria.
 */
export async function conciliarCobroAccion(
  cobroId: string,
  transactionId: string,
  senderName?: string | null
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();

    if (user.esDemo) {
      return { ok: false, error: "La conciliación bancaria no está disponible en la demo." };
    }

    const referencia = referenciaLedgerMail(transactionId);
    if (!referencia) {
      return { ok: false, error: "La transferencia no tiene una referencia válida." };
    }

    // Buscar el cobro y validar propiedad
    const cobro = await prisma.cobro.findFirst({
      where: { id: cobroId, gastoComun: { condominio: { userId: user.id } } },
      select: {
        id: true,
        estado: true,
        unidadId: true,
        gastoComunId: true,
        gastoComun: { select: { condominioId: true, condominio: { select: { esDemo: true } } } },
      },
    });

    if (!cobro) {
      return { ok: false, error: "Cobro no encontrado o sin permisos." };
    }
    if (cobro.gastoComun.condominio.esDemo) {
      return { ok: false, error: "La conciliación bancaria no está disponible en la demo." };
    }

    if (cobro.estado === "PAGADO") {
      return { ok: false, error: "Este cobro ya está marcado como PAGADO." };
    }

    const resultado = await prisma.$transaction(async (tx) => {
      // Serializa la misma referencia dentro del condominio; evita que dos requests acrediten
      // cobros distintos después de observar ambos que la referencia aún no existía.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cobro.gastoComun.condominioId}), hashtext(${referencia}))`;

      const existeRef = await tx.cobro.findFirst({
        where: {
          gastoComun: { condominioId: cobro.gastoComun.condominioId },
          referenciaPago: referencia,
        },
        select: { id: true },
      });
      if (existeRef) return "duplicada" as const;

      const actualizado = await tx.cobro.updateMany({
        where: { id: cobroId, estado: "PENDIENTE" },
        data: {
          estado: "PAGADO",
          fechaPago: new Date(),
          metodoPago: "TEF",
          referenciaPago: referencia,
        },
      });
      return actualizado.count === 1 ? ("actualizada" as const) : ("carrera" as const);
    });

    if (resultado === "duplicada") {
      return { ok: false, error: "Esta referencia de transferencia ya fue conciliada previamente." };
    }
    if (resultado === "carrera") {
      return { ok: false, error: "El cobro fue conciliado por otra operación." };
    }

    // Guardar mapeo histórico si el remitente existe
    const remitenteNorm = normalizarRemitente(senderName);
    if (remitenteNorm && remitenteNorm.length > 2) {
      try {
        const existentes = await prisma.historialConciliacion.findMany({
          where: { condominioId: cobro.gastoComun.condominioId },
          select: { id: true, senderName: true },
        });
        const legados = existentes.filter((h) => normalizarRemitente(h.senderName) === remitenteNorm);
        await prisma.$transaction(async (tx) => {
          if (legados.length > 0) {
            const [principal, ...duplicados] = legados;
            if (duplicados.length > 0) {
              await tx.historialConciliacion.deleteMany({
                where: { id: { in: duplicados.map((item) => item.id) } },
              });
            }
            await tx.historialConciliacion.update({
              where: { id: principal.id },
              data: { senderName: remitenteNorm, unidadId: cobro.unidadId },
            });
          } else {
            await tx.historialConciliacion.create({
              data: {
                condominioId: cobro.gastoComun.condominioId,
                senderName: remitenteNorm,
                unidadId: cobro.unidadId,
              },
            });
          }
        });
      } catch (err) {
        console.error("No se pudo guardar historial de conciliacion:", err);
      }
    }

    // Revalidar caché Next.js
    revalidatePath(`/edificios/${cobro.gastoComun.condominioId}/cobro/${cobro.gastoComunId}`);
    revalidatePath(`/edificios/${cobro.gastoComun.condominioId}/conciliacion`);
    revalidatePath(`/edificios/${cobro.gastoComun.condominioId}`);

    return { ok: true };
  } catch (error) {
    console.error("No se pudo conciliar el cobro.", error instanceof Error ? error.name : "Error");
    return { ok: false, error: "No pudimos procesar la conciliación." };
  }
}
