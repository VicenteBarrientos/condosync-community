import * as XLSX from "xlsx";
import { categoriaPartidaLabel } from "./partidas";
import { nombreMes } from "./utils";

export type PartidaExcel = { categoria: string; descripcion: string; monto: number };
export type CobroExcel = {
  unidad: string;
  residente: string;
  montoCuota: number;
  montoFondo: number;
  saldoAnterior: number;
  interes: number;
  montoMultas: number;
  monto: number;
  estado: "PAGADO" | "PENDIENTE";
};

/**
 * Arma el .xlsx de un gasto común: resumen, partidas del mes y el detalle de cobro por
 * unidad (o solo la propia, cuando lo pide un residente desde el portal).
 */
export function exportarGastoComunExcel(args: {
  condominioNombre: string;
  mes: number;
  anio: number;
  fechaVencimiento: Date | string | null;
  partidas: PartidaExcel[];
  cobros: CobroExcel[];
}): Buffer {
  const totalPartidas = args.partidas.reduce((s, p) => s + p.monto, 0);
  const recaudado = args.cobros.filter((c) => c.estado === "PAGADO").reduce((s, c) => s + c.monto, 0);
  const pendiente = args.cobros.filter((c) => c.estado === "PENDIENTE").reduce((s, c) => s + c.monto, 0);

  const filasResumen = [
    { Campo: "Edificio", Valor: args.condominioNombre },
    { Campo: "Periodo", Valor: `${nombreMes(args.mes)} ${args.anio}` },
    { Campo: "Vence", Valor: args.fechaVencimiento ? new Date(args.fechaVencimiento).toLocaleDateString("es-CL") : "Sin fecha" },
    { Campo: "Total gasto común", Valor: totalPartidas },
    { Campo: "Recaudado", Valor: recaudado },
    { Campo: "Pendiente", Valor: pendiente },
  ];
  const hojaResumen = XLSX.utils.json_to_sheet(filasResumen, { header: ["Campo", "Valor"], skipHeader: true });
  hojaResumen["!cols"] = [{ wch: 20 }, { wch: 28 }];

  const filasPartidas = args.partidas.map((p) => ({
    Categoría: categoriaPartidaLabel(p.categoria as Parameters<typeof categoriaPartidaLabel>[0]),
    Descripción: p.descripcion,
    Monto: p.monto,
  }));
  const hojaPartidas = XLSX.utils.json_to_sheet(filasPartidas, { header: ["Categoría", "Descripción", "Monto"] });
  hojaPartidas["!cols"] = [{ wch: 16 }, { wch: 32 }, { wch: 12 }];

  const filasCobros = args.cobros.map((c) => ({
    Unidad: c.unidad,
    Residente: c.residente,
    Cuota: c.montoCuota,
    "Fondo reserva": c.montoFondo,
    "Saldo anterior": c.saldoAnterior,
    Interés: c.interes,
    Multas: c.montoMultas,
    Total: c.monto,
    Estado: c.estado === "PAGADO" ? "Pagado" : "Pendiente",
  }));
  const hojaCobros = XLSX.utils.json_to_sheet(filasCobros, {
    header: ["Unidad", "Residente", "Cuota", "Fondo reserva", "Saldo anterior", "Interés", "Multas", "Total", "Estado"],
  });
  hojaCobros["!cols"] = [{ wch: 8 }, { wch: 24 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }];

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hojaResumen, "Resumen");
  XLSX.utils.book_append_sheet(libro, hojaPartidas, "Partidas");
  XLSX.utils.book_append_sheet(libro, hojaCobros, "Cobros");
  return XLSX.write(libro, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
