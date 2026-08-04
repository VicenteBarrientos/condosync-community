import { prisma } from "./prisma";
import { hoyChileUTC } from "./utils";
import { withRetry } from "./retry";

/**
 * Capa de lectura con aislamiento multi-tenant.
 * TODAS las consultas filtran por userId (directo o vía relación) para evitar IDOR:
 * un usuario nunca puede leer datos de condominios que no le pertenecen.
 */

export function getCondominiosDeUsuario(userId: string) {
  return withRetry(
    () =>
      prisma.condominio.findMany({
        where: { userId },
        include: { _count: { select: { unidades: true } } },
        orderBy: { createdAt: "desc" },
      }),
    { onlyTransient: true }
  );
}

export function getCondominioDetalle(id: string, userId: string) {
  return withRetry(
    () =>
      prisma.condominio.findFirst({
        where: { id, userId },
        include: {
          unidades: {
            include: { residente: true },
            orderBy: [{ piso: "asc" }, { numero: "asc" }],
          },
          gastosCom: {
            orderBy: [{ anio: "desc" }, { mes: "desc" }],
            include: {
              cobros: { select: { id: true, monto: true, estado: true, unidadId: true } },
            },
          },
        },
      }),
    { onlyTransient: true }
  );
}

/**
 * Datos del dashboard interactivo del edificio, en un solo viaje a la base.
 * Trae TODO lo que los visuales necesitan (cobros con desglose, partidas por categoría,
 * unidades con residente) ya recortado a campos serializables para el client component.
 * La deuda vigente NO se suma aquí: el modelo de arrastre exige mirar solo el último
 * gasto emitido (ver deudaVigente en utils.ts) y eso lo resuelve el cliente.
 */
export function getDashboardEdificio(id: string, userId: string) {
  return withRetry(
    () =>
      prisma.condominio.findFirst({
        where: { id, userId },
        select: {
          id: true,
          nombre: true,
          direccion: true,
          comuna: true,
          banco: true,
          tipoCuenta: true,
          numeroCuenta: true,
          nombreTitular: true,
          unidades: {
            select: {
              id: true,
              numero: true,
              piso: true,
              metrosCuadrados: true,
              residente: {
                select: { nombre: true, email: true, telefono: true, medioEntrega: true },
              },
            },
            orderBy: [{ piso: "asc" }, { numero: "asc" }],
          },
          gastosCom: {
            orderBy: [{ anio: "asc" }, { mes: "asc" }],
            select: {
              id: true,
              mes: true,
              anio: true,
              fechaVencimiento: true,
              partidas: { select: { categoria: true, monto: true } },
              cobros: {
                select: {
                  unidadId: true,
                  estado: true,
                  monto: true,
                  montoCuota: true,
                  montoFondo: true,
                  saldoAnterior: true,
                  interes: true,
                  montoMultas: true,
                  fechaPago: true,
                },
              },
            },
          },
          _count: {
            select: {
              comunicados: true,
            },
          },
        },
      }),
    { onlyTransient: true }
  );
}

export function getGastoComunDetalle(gastoId: string, userId: string) {
  return withRetry(
    () =>
      prisma.gastoComun.findFirst({
        // La propiedad se valida subiendo por la relación hasta condominio.userId.
        where: { id: gastoId, condominio: { userId } },
        include: {
          condominio: true,
          partidas: {
            include: {
              esquema: { select: { nombre: true } },
              comprobantes: {
                select: { id: true, nombreArchivo: true, tamano: true, createdAt: true },
                orderBy: { createdAt: "desc" },
              },
            },
            orderBy: [{ categoria: "asc" }, { createdAt: "asc" }],
          },
          cobros: {
            include: {
              unidad: { include: { residente: true } },
              avisos: { orderBy: { sentAt: "desc" } },
            },
            orderBy: [{ unidad: { piso: "asc" } }, { unidad: { numero: "asc" } }],
          },
        },
      }),
    { onlyTransient: true }
  );
}

/** Estado de cuenta de una unidad: todos sus cobros con el mes al que pertenecen. */
export function getUnidadEstadoCuenta(unidadId: string, userId: string) {
  return withRetry(
    () =>
      prisma.unidad.findFirst({
        // Propiedad validada vía condominio.userId (anti-IDOR).
        where: { id: unidadId, condominio: { userId } },
        include: {
          residente: true,
          condominio: { select: { id: true, nombre: true } },
          cobros: {
            include: {
              gastoComun: { select: { id: true, mes: true, anio: true, fechaVencimiento: true } },
              avisos: { orderBy: { sentAt: "desc" }, take: 1 },
            },
            orderBy: [{ gastoComun: { anio: "desc" } }, { gastoComun: { mes: "desc" } }],
          },
        },
      }),
    { onlyTransient: true }
  );
}

/** Historial de comunicados de un edificio, más recientes primero. */
export function getComunicadosCondominio(condominioId: string, userId: string) {
  return withRetry(
    () =>
      prisma.comunicado.findMany({
        where: { condominioId, condominio: { userId } },
        include: { _count: { select: { unidades: true } } },
        orderBy: { createdAt: "desc" },
      }),
    { onlyTransient: true }
  );
}

/** Detalle de un comunicado: destinatarios (con residente) para armar los links de envío. */
export function getComunicadoDetalle(comunicadoId: string, userId: string) {
  return withRetry(
    () =>
      prisma.comunicado.findFirst({
        where: { id: comunicadoId, condominio: { userId } },
        include: {
          condominio: {
            select: {
              id: true,
              nombre: true,
              esDemo: true,
              unidades: {
                select: { id: true, numero: true, residente: { select: { nombre: true, email: true, telefono: true } } },
                orderBy: [{ piso: "asc" }, { numero: "asc" }],
              },
            },
          },
          unidades: {
            select: {
              unidad: {
                select: { id: true, numero: true, residente: { select: { nombre: true, email: true, telefono: true } } },
              },
            },
          },
        },
      }),
    { onlyTransient: true }
  );
}

/** Condominio con unidades (id/numero/residente) para elegir destinatarios de un comunicado. */
export function getCondominioParaComunicado(id: string, userId: string) {
  return withRetry(
    () =>
      prisma.condominio.findFirst({
        where: { id, userId },
        select: {
          id: true,
          nombre: true,
          unidades: {
            select: { id: true, numero: true, piso: true, residente: { select: { nombre: true } } },
            orderBy: [{ piso: "asc" }, { numero: "asc" }],
          },
        },
      }),
    { onlyTransient: true }
  );
}

/**
 * Estado de cuenta de una unidad, para el PORTAL DE RESIDENTES (sin chequeo de userId: quien
 * llama debe pasar un unidadId que ya viene de la sesión del propio residente, nunca de un
 * input externo sin validar).
 */
export function getEstadoCuentaPortal(unidadId: string) {
  return withRetry(
    () =>
      prisma.unidad.findUnique({
        where: { id: unidadId },
        include: {
          condominio: { select: { nombre: true, banco: true, tipoCuenta: true, numeroCuenta: true, nombreTitular: true, rutTitular: true } },
          cobros: {
            include: {
              gastoComun: {
                select: {
                  id: true,
                  mes: true,
                  anio: true,
                  fechaVencimiento: true,
                  partidas: {
                    include: {
                      comprobantes: {
                        select: { id: true, nombreArchivo: true, tamano: true, createdAt: true },
                        orderBy: { createdAt: "desc" },
                      },
                    },
                    orderBy: [{ categoria: "asc" }, { createdAt: "asc" }],
                  },
                },
              },
            },
            orderBy: [{ gastoComun: { anio: "desc" } }, { gastoComun: { mes: "desc" } }],
          },
        },
      }),
    { onlyTransient: true }
  );
}

/** Comunicados visibles para una unidad: los "para todos" del condominio + los dirigidos a ella. */
export function getComunicadosParaUnidad(condominioId: string, unidadId: string) {
  return withRetry(
    () =>
      prisma.comunicado.findMany({
        where: {
          condominioId,
          OR: [{ paraTodos: true }, { unidades: { some: { unidadId } } }],
        },
        orderBy: { createdAt: "desc" },
      }),
    { onlyTransient: true }
  );
}

/** Solicitudes de todas las unidades de un edificio (admin), más recientes primero. */
export function getSolicitudesCondominio(condominioId: string, userId: string) {
  return withRetry(
    () =>
      prisma.solicitud.findMany({
        where: { unidad: { condominioId, condominio: { userId } } },
        include: { unidad: { select: { numero: true, residente: { select: { nombre: true } } } } },
        orderBy: [{ estado: "asc" }, { createdAt: "desc" }], // ABIERTA < EN_PROCESO < RESUELTA (orden del enum)
      }),
    { onlyTransient: true }
  );
}

/** Solicitudes de la propia unidad (portal del residente). */
export function getSolicitudesDeUnidad(unidadId: string) {
  return withRetry(
    () =>
      prisma.solicitud.findMany({
        where: { unidadId },
        orderBy: { createdAt: "desc" },
      }),
    { onlyTransient: true }
  );
}

/** Espacios comunes con sus reservas (admin): pendientes primero, luego próximas aprobadas. */
export function getEspaciosCondominio(condominioId: string, userId: string) {
  return withRetry(
    () =>
      prisma.espacioComun.findMany({
        where: { condominioId, condominio: { userId } },
        include: {
          reservas: {
            // "gte hoy (medianoche Chile)" para que la reserva de HOY siga visible toda la tarde-noche.
            where: { OR: [{ estado: "PENDIENTE" }, { estado: "APROBADA", fecha: { gte: hoyChileUTC() } }] },
            include: { unidad: { select: { numero: true, residente: { select: { nombre: true } } } } },
            orderBy: [{ estado: "asc" }, { fecha: "asc" }],
          },
        },
        orderBy: { nombre: "asc" },
      }),
    { onlyTransient: true }
  );
}

/** Espacios del condominio del residente + días ya aprobados (para elegir fecha con información). */
export function getEspaciosParaPortal(condominioId: string) {
  return withRetry(
    () =>
      prisma.espacioComun.findMany({
        where: { condominioId },
        include: {
          reservas: {
            where: { estado: "APROBADA", fecha: { gte: hoyChileUTC() } },
            select: { fecha: true },
            orderBy: { fecha: "asc" },
          },
        },
        orderBy: { nombre: "asc" },
      }),
    { onlyTransient: true }
  );
}

/** Reservas de la propia unidad (portal del residente). */
export function getReservasDeUnidad(unidadId: string) {
  return withRetry(
    () =>
      prisma.reserva.findMany({
        where: { unidadId },
        include: { espacio: { select: { nombre: true } } },
        orderBy: { fecha: "desc" },
      }),
    { onlyTransient: true }
  );
}

/** Votaciones de un edificio (admin), con votos para calcular resultados. */
export function getVotacionesCondominio(condominioId: string, userId: string) {
  return withRetry(
    () =>
      prisma.votacion.findMany({
        where: { condominioId, condominio: { userId } },
        include: { opciones: true, votos: { select: { opcionId: true, unidadId: true } } },
        orderBy: { createdAt: "desc" },
      }),
    { onlyTransient: true }
  );
}

/** Votaciones del condominio del residente (el portal solo muestra agregados, nunca votos ajenos). */
export function getVotacionesParaPortal(condominioId: string) {
  return withRetry(
    () =>
      prisma.votacion.findMany({
        where: { condominioId },
        include: { opciones: true, votos: { select: { opcionId: true, unidadId: true } } },
        orderBy: { createdAt: "desc" },
      }),
    { onlyTransient: true }
  );
}

/** Coeficientes del esquema default PORCENTAJE (unidadId → valor), para ponderar votaciones. */
export async function getCoeficientesDefault(condominioId: string): Promise<Map<string, number> | null> {
  const esquema = await withRetry(
    () =>
      prisma.esquemaCoeficiente.findFirst({
        where: { condominioId, esDefault: true, modo: "PORCENTAJE" },
        select: { coeficientes: { select: { unidadId: true, valor: true } } },
      }),
    { onlyTransient: true }
  );
  if (!esquema || esquema.coeficientes.length === 0) return null;
  return new Map(esquema.coeficientes.map((c) => [c.unidadId, c.valor]));
}

/** Condominio con unidades, esquemas y coeficientes para la pantalla de Coeficientes. */
export function getCondominioCoeficientes(id: string, userId: string) {
  return withRetry(
    () =>
      prisma.condominio.findFirst({
        where: { id, userId },
        select: {
          id: true,
          nombre: true,
          fondoReservaModo: true,
          fondoReservaValor: true,
          fondoReservaEsquemaId: true,
          tasaMoraBasisPoints: true,
          unidades: {
            select: { id: true, numero: true, piso: true, residente: { select: { nombre: true } } },
            orderBy: [{ piso: "asc" }, { numero: "asc" }],
          },
          esquemasCoeficiente: {
            select: {
              id: true,
              nombre: true,
              modo: true,
              esDefault: true,
              coeficientes: { select: { unidadId: true, valor: true } },
            },
            orderBy: [{ esDefault: "desc" }, { nombre: "asc" }],
          },
        },
      }),
    { onlyTransient: true }
  );
}
