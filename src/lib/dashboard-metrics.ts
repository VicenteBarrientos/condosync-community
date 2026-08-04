import { categoriaPartidaLabel } from "./partidas";
import { esMoroso } from "./utils";
import type { CategoriaPartida } from "@prisma/client";

export type DashboardCobro = {
  unidadId: string;
  estado: "PENDIENTE" | "PAGADO";
  monto: number;
  montoCuota: number;
  montoFondo: number;
  saldoAnterior: number;
  interes: number;
  montoMultas: number;
  fechaPago: string | null;
};

export type DashboardGasto = {
  id: string;
  mes: number;
  anio: number;
  fechaVencimiento: string | null;
  partidas: { categoria: CategoriaPartida; monto: number }[];
  cobros: DashboardCobro[];
};

export type DashboardUnidad = {
  id: string;
  numero: string;
  piso: number | null;
  metrosCuadrados: number | null;
  residente: {
    nombre: string;
    email: string | null;
    telefono: string | null;
    medioEntrega: string | null;
  } | null;
};

export type DashboardEdificioPayload = {
  id: string;
  nombre: string;
  direccion: string;
  comuna: string;
  banco: string | null;
  tipoCuenta: string | null;
  numeroCuenta: string | null;
  nombreTitular: string | null;
  unidades: DashboardUnidad[];
  gastosCom: DashboardGasto[];
  comunicadosCount: number;
};

export type PeriodKey = string; // "2026-07"

export function periodKey(mes: number, anio: number): PeriodKey {
  return `${anio}-${String(mes).padStart(2, "0")}`;
}

export function parsePeriodKey(key: PeriodKey): { mes: number; anio: number } {
  const [anio, mes] = key.split("-").map(Number);
  return { mes, anio };
}

export type MesMetrics = {
  key: PeriodKey;
  id: string;
  mes: number;
  anio: number;
  fechaVencimiento: string | null;
  total: number;
  recaudado: number;
  pendiente: number;
  pct: number;
  cobrosCount: number;
  pagadosCount: number;
  porCategoria: { categoria: CategoriaPartida; label: string; monto: number }[];
};

export function metricsPorMes(gastos: DashboardGasto[]): MesMetrics[] {
  return gastos.map((g) => {
    const total = g.cobros.reduce((s, c) => s + c.monto, 0);
    const recaudado = g.cobros.filter((c) => c.estado === "PAGADO").reduce((s, c) => s + c.monto, 0);
    const pendiente = total - recaudado;
    const catMap = new Map<CategoriaPartida, number>();
    for (const p of g.partidas) {
      catMap.set(p.categoria, (catMap.get(p.categoria) ?? 0) + p.monto);
    }
    const porCategoria = [...catMap.entries()]
      .map(([categoria, monto]) => ({
        categoria,
        label: categoriaPartidaLabel(categoria),
        monto,
      }))
      .sort((a, b) => b.monto - a.monto);

    return {
      key: periodKey(g.mes, g.anio),
      id: g.id,
      mes: g.mes,
      anio: g.anio,
      fechaVencimiento: g.fechaVencimiento,
      total,
      recaudado,
      pendiente,
      pct: total > 0 ? Math.round((recaudado / total) * 100) : 0,
      cobrosCount: g.cobros.length,
      pagadosCount: g.cobros.filter((c) => c.estado === "PAGADO").length,
      porCategoria,
    };
  });
}

export type DeudorRow = {
  unidadId: string;
  numero: string;
  residente: string | null;
  monto: number;
  moroso: boolean;
};

/**
 * Deuda vigente: solo cobros PENDIENTES del último gasto emitido (modelo de arrastre).
 */
export function deudoresVigentes(
  gastos: DashboardGasto[],
  unidades: DashboardUnidad[],
  ahora: Date = new Date()
): { deudores: DeudorRow[]; deudaTotal: number; ultimo: DashboardGasto | null } {
  if (gastos.length === 0) return { deudores: [], deudaTotal: 0, ultimo: null };

  const ultimo = gastos.reduce((a, b) =>
    b.anio * 100 + b.mes > a.anio * 100 + a.mes ? b : a
  );
  const byId = new Map(unidades.map((u) => [u.id, u]));

  const deudores = ultimo.cobros
    .filter((c) => c.estado === "PENDIENTE")
    .map((c) => {
      const u = byId.get(c.unidadId);
      return {
        unidadId: c.unidadId,
        numero: u?.numero ?? "—",
        residente: u?.residente?.nombre ?? null,
        monto: c.monto,
        moroso: esMoroso(c.estado, ultimo.fechaVencimiento, ahora),
      };
    })
    .sort((a, b) => b.monto - a.monto);

  return {
    deudores,
    deudaTotal: deudores.reduce((s, d) => s + d.monto, 0),
    ultimo,
  };
}

export function fondoReservaRecaudado(gastos: DashboardGasto[]): number {
  return gastos.reduce(
    (s, g) => s + g.cobros.filter((c) => c.estado === "PAGADO").reduce((x, c) => x + c.montoFondo, 0),
    0
  );
}

export function aggregateCategories(meses: MesMetrics[]): { label: string; monto: number; categoria: CategoriaPartida }[] {
  const map = new Map<CategoriaPartida, number>();
  for (const m of meses) {
    for (const c of m.porCategoria) {
      map.set(c.categoria, (map.get(c.categoria) ?? 0) + c.monto);
    }
  }
  return [...map.entries()]
    .map(([categoria, monto]) => ({ categoria, label: categoriaPartidaLabel(categoria), monto }))
    .sort((a, b) => b.monto - a.monto);
}

/** Paleta validada para visuales del dashboard. */
export const DASH_COLORS = {
  blue: "#2563eb",
  orange: "#ea580c",
  teal: "#0d9488",
  violet: "#7c3aed",
  green: "#16a34a",
  amber: "#d97706",
  red: "#dc2626",
  gray: "#9ca3af",
  track: "#f3f4f6",
} as const;

export const CATEGORY_COLORS: Record<string, string> = {
  ADMINISTRACION: DASH_COLORS.blue,
  CONSUMO: DASH_COLORS.orange,
  CONSERVACION: DASH_COLORS.teal,
  OTROS: DASH_COLORS.violet,
};
