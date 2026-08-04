import type { MedioEntrega } from "@prisma/client";
import { esMedioEntrega } from "./medio-entrega";
import { esMoroso } from "./utils";

export type FiltroExportColilla = "todas" | "impreso" | "digital" | "morosas";

export type CobroParaFiltroColilla = {
  id: string;
  unidadId: string;
  estado: "PAGADO" | "PENDIENTE";
  unidad: {
    residente: {
      medioEntrega: MedioEntrega;
      email: string | null;
      telefono: string | null;
    } | null;
  };
};

export function parsearFiltroExportColilla(raw: string | null | undefined): FiltroExportColilla {
  if (raw === "impreso" || raw === "digital" || raw === "morosas") return raw;
  return "todas";
}

export function parsearMedioEntregaQuery(raw: string | null | undefined): MedioEntrega | null {
  if (!raw) return null;
  return esMedioEntrega(raw) ? raw : null;
}

export function parsearUnidadesQuery(raw: string | null | undefined): Set<string> | null {
  if (!raw?.trim()) return null;
  const ids = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return ids.length > 0 ? new Set(ids) : null;
}

export function filtrarCobrosColilla<T extends CobroParaFiltroColilla>(
  cobros: T[],
  opts: {
    filtro: FiltroExportColilla;
    medio?: MedioEntrega | null;
    unidadIds?: Set<string> | null;
    fechaVencimiento?: Date | string | null;
    ahora?: Date;
  }
): T[] {
  const ahora = opts.ahora ?? new Date();
  return cobros.filter((c) => {
    if (opts.unidadIds && !opts.unidadIds.has(c.unidadId)) return false;
    const medio = c.unidad.residente?.medioEntrega ?? "IMPRESO";
    if (opts.medio && medio !== opts.medio) return false;
    if (opts.filtro === "impreso" && medio !== "IMPRESO") return false;
    if (opts.filtro === "digital" && medio === "IMPRESO") return false;
    if (opts.filtro === "morosas" && !esMoroso(c.estado, opts.fechaVencimiento, ahora)) return false;
    return true;
  });
}

export function urlExportPdfLibro(
  basePath: string,
  opts: { filtro?: FiltroExportColilla; medio?: MedioEntrega | null; unidadIds?: string[] }
): string {
  const params = new URLSearchParams();
  if (opts.filtro && opts.filtro !== "todas") params.set("filtro", opts.filtro);
  if (opts.medio) params.set("medio", opts.medio);
  if (opts.unidadIds?.length) params.set("unidades", opts.unidadIds.join(","));
  const q = params.toString();
  return q ? `${basePath}?${q}` : basePath;
}