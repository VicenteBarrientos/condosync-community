import { valorAPorcentaje } from "./calculo";
import {
  filtrarCobrosColilla,
  parsearFiltroExportColilla,
  parsearMedioEntregaQuery,
  parsearUnidadesQuery,
  type FiltroExportColilla,
} from "./colilla-filtros";
import { linkPortalResidente } from "./colilla-mensajes";
import { getCoeficientesDefault } from "./data";
import { agruparPartidasDetalle, type PartidaGrupoColilla } from "./colilla-partidas";
import { prefsFirmaAdmin, urlFirmaParaColilla } from "./firma-admin";
import { prisma } from "./prisma";
import type { ColillaArgs } from "./pdf-colilla";

/** Coeficiente de prorrateo legible en la colilla: 4,696952% (6 decimales). */
export function formatCoeficienteColilla(valor: number): string {
  return `${valorAPorcentaje(valor).toFixed(6).replace(".", ",")}%`;
}

function resumenPorCategoria(grupos: PartidaGrupoColilla[]): { categoria: string; total: number }[] {
  return grupos.map((g) => ({ categoria: g.categoria, total: g.subtotal }));
}

export function resolverLinkQrColilla(args: {
  estado: "PAGADO" | "PENDIENTE";
  monto: number;
}): string | null {
  if (args.estado !== "PENDIENTE" || args.monto <= 0) return null;
  return linkPortalResidente();
}

type CobroConUnidad = {
  id: string;
  unidadId: string;
  montoCuota: number;
  montoFondo: number;
  saldoAnterior: number;
  interes: number;
  montoMultas: number;
  monto: number;
  estado: "PAGADO" | "PENDIENTE";
  multas: { motivo: string; monto: number }[];
  unidad: {
    numero: string;
    piso: number | null;
    residente: { nombre: string; medioEntrega: import("@prisma/client").MedioEntrega; email: string | null; telefono: string | null } | null;
  };
};

async function mapearColillas(
  cobros: CobroConUnidad[],
  ctx: {
    condominio: ColillaArgs["condominio"];
    gasto: ColillaArgs["gasto"];
    partidasPorCategoria: ColillaArgs["partidasPorCategoria"];
    partidasAgrupadas: PartidaGrupoColilla[];
    totalPartidas: number;
    coefMap: Map<string, number> | null;
    firmaUrl: string | null;
  }
): Promise<ColillaArgs[]> {
  const emitidoEn = new Date();
  const out: ColillaArgs[] = [];
  for (const c of cobros) {
    const coefValor = ctx.coefMap?.get(c.unidadId);
    out.push({
      cobroId: c.id,
      condominio: ctx.condominio,
      gasto: ctx.gasto,
      unidad: { numero: c.unidad.numero, piso: c.unidad.piso },
      residenteNombre: c.unidad.residente?.nombre ?? null,
      medioEntrega: c.unidad.residente?.medioEntrega ?? "IMPRESO",
      coeficientePct: coefValor != null ? formatCoeficienteColilla(coefValor) : null,
      cobro: {
        montoCuota: c.montoCuota,
        montoFondo: c.montoFondo,
        saldoAnterior: c.saldoAnterior,
        interes: c.interes,
        montoMultas: c.montoMultas,
        monto: c.monto,
        estado: c.estado,
      },
      partidasPorCategoria: ctx.partidasPorCategoria,
      partidasAgrupadas: ctx.partidasAgrupadas,
      multasDetalle: c.multas,
      totalPartidas: ctx.totalPartidas,
      emitidoEn,
      firmaUrl: ctx.firmaUrl,
      linkPagoQr: resolverLinkQrColilla({
        estado: c.estado,
        monto: c.monto,
      }),
    });
  }
  return out;
}

export type OpcionesCargaColillas = {
  unidadId?: string;
  filtro?: FiltroExportColilla;
  medio?: import("@prisma/client").MedioEntrega | null;
  unidadIds?: Set<string> | null;
};

/**
 * Carga los datos de colilla para un gasto común (todas las unidades o una sola).
 * Valida propiedad vía condominio.userId. Devuelve null si no hay acceso o cobros.
 */
export async function cargarColillasGastoComun(
  gastoId: string,
  condominioId: string,
  userId: string,
  opts?: OpcionesCargaColillas
): Promise<ColillaArgs[] | null> {
  const gasto = await prisma.gastoComun.findFirst({
    where: { id: gastoId, condominioId, condominio: { userId } },
    include: {
      condominio: {
        select: {
          nombre: true,
          direccion: true,
          comuna: true,
          rutTitular: true,
          banco: true,
          tipoCuenta: true,
          numeroCuenta: true,
          nombreTitular: true,
        },
      },
      partidas: {
        select: { categoria: true, descripcion: true, monto: true },
        orderBy: [{ categoria: "asc" }, { createdAt: "asc" }],
      },
      cobros: {
        where: opts?.unidadId ? { unidadId: opts.unidadId } : undefined,
        include: {
          multas: { select: { motivo: true, monto: true } },
          unidad: {
            include: {
              residente: {
                select: { nombre: true, medioEntrega: true, email: true, telefono: true },
              },
            },
          },
        },
        orderBy: [{ unidad: { piso: "asc" } }, { unidad: { numero: "asc" } }],
      },
    },
  });
  if (!gasto || gasto.cobros.length === 0) return null;

  const cobrosFiltrados = filtrarCobrosColilla(gasto.cobros, {
    filtro: opts?.filtro ?? "todas",
    medio: opts?.medio,
    unidadIds: opts?.unidadIds,
    fechaVencimiento: gasto.fechaVencimiento,
  });
  if (cobrosFiltrados.length === 0) return null;

  const coefMap = await getCoeficientesDefault(condominioId);
  const partidasAgrupadas = agruparPartidasDetalle(gasto.partidas);
  const partidasPorCategoria = resumenPorCategoria(partidasAgrupadas);
  const totalPartidas = gasto.partidas.reduce((s, p) => s + p.monto, 0);
  const firmaUrl = urlFirmaParaColilla(await prefsFirmaAdmin(userId), userId);

  return mapearColillas(cobrosFiltrados, {
    condominio: gasto.condominio,
    gasto: { mes: gasto.mes, anio: gasto.anio, fechaVencimiento: gasto.fechaVencimiento },
    partidasPorCategoria,
    partidasAgrupadas,
    totalPartidas,
    coefMap,
    firmaUrl,
  });
}

export function parsearOpcionesExportColilla(searchParams: URLSearchParams): OpcionesCargaColillas {
  return {
    filtro: parsearFiltroExportColilla(searchParams.get("filtro")),
    medio: parsearMedioEntregaQuery(searchParams.get("medio")),
    unidadIds: parsearUnidadesQuery(searchParams.get("unidades")),
  };
}

/** Datos de colilla para un residente autenticado (solo su cobro). */
export async function cargarColillaResidente(cobroId: string, unidadId: string): Promise<ColillaArgs | null> {
  const cobro = await prisma.cobro.findFirst({
    where: { id: cobroId, unidadId },
    include: {
      multas: { select: { motivo: true, monto: true } },
      unidad: {
        include: { residente: { select: { nombre: true } } },
      },
      gastoComun: {
        include: {
          condominio: {
            select: {
              id: true,
              nombre: true,
              direccion: true,
              comuna: true,
              rutTitular: true,
              banco: true,
              tipoCuenta: true,
              numeroCuenta: true,
              nombreTitular: true,
            },
          },
          partidas: {
            select: { categoria: true, descripcion: true, monto: true },
            orderBy: [{ categoria: "asc" }, { createdAt: "asc" }],
          },
        },
      },
    },
  });
  if (!cobro) return null;

  const coefMap = await getCoeficientesDefault(cobro.gastoComun.condominio.id);
  const partidas = cobro.gastoComun.partidas;
  const partidasAgrupadas = agruparPartidasDetalle(partidas);
  const coefValor = coefMap?.get(cobro.unidadId);
  const emitidoEn = new Date();
  // Portal residente: firma del dueño del edificio.
  const condoOwner = await prisma.condominio.findUnique({
    where: { id: cobro.gastoComun.condominio.id },
    select: { userId: true },
  });
  const firmaUrl = condoOwner
    ? urlFirmaParaColilla(await prefsFirmaAdmin(condoOwner.userId), condoOwner.userId)
    : "/firma-demo.png";

  return {
    cobroId: cobro.id,
    condominio: cobro.gastoComun.condominio,
    gasto: {
      mes: cobro.gastoComun.mes,
      anio: cobro.gastoComun.anio,
      fechaVencimiento: cobro.gastoComun.fechaVencimiento,
    },
    unidad: { numero: cobro.unidad.numero, piso: cobro.unidad.piso },
    residenteNombre: cobro.unidad.residente?.nombre ?? null,
    coeficientePct: coefValor != null ? formatCoeficienteColilla(coefValor) : null,
    cobro: {
      montoCuota: cobro.montoCuota,
      montoFondo: cobro.montoFondo,
      saldoAnterior: cobro.saldoAnterior,
      interes: cobro.interes,
      montoMultas: cobro.montoMultas,
      monto: cobro.monto,
      estado: cobro.estado,
    },
    partidasPorCategoria: resumenPorCategoria(partidasAgrupadas),
    partidasAgrupadas,
    multasDetalle: cobro.multas,
    totalPartidas: partidas.reduce((s, p) => s + p.monto, 0),
    emitidoEn,
    firmaUrl,
    linkPagoQr: resolverLinkQrColilla({
      estado: cobro.estado,
      monto: cobro.monto,
    }),
  };
}

/** Carga un cobro con contexto para envío digital de colilla (admin). */
export async function cargarCobroParaColilla(cobroId: string, userId: string) {
  return prisma.cobro.findFirst({
    where: { id: cobroId, gastoComun: { condominio: { userId } } },
    include: {
      unidad: { include: { residente: true } },
      gastoComun: { include: { condominio: true } },
    },
  });
}
