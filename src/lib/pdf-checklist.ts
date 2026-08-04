import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { MedioEntrega } from "@prisma/client";
import { medioEntregaLabel } from "./medio-entrega";
import { formatCLP, formatFecha, nombreMes } from "./utils";

export type FilaChecklist = {
  numero: string;
  piso: number | null;
  residenteNombre: string | null;
  monto: number;
  estado: "PAGADO" | "PENDIENTE";
  moroso: boolean;
  medioEntrega: MedioEntrega;
};

const MARGEN = 48;
const ANCHO = 612;
const ALTO = 792;

export async function generarChecklistPdf(args: {
  condominioNombre: string;
  mes: number;
  anio: number;
  filas: FilaChecklist[];
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const pagina = doc.addPage([ANCHO, ALTO]);
  const fuente = await doc.embedFont(StandardFonts.Helvetica);
  const fuenteBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const gris900 = rgb(0.11, 0.11, 0.13);
  const gris500 = rgb(0.42, 0.45, 0.5);
  const lineaGris = rgb(0.89, 0.9, 0.92);

  let y = ALTO - MARGEN;
  pagina.drawText("Checklist de reparto — conserje", { x: MARGEN, y, size: 15, font: fuenteBold, color: gris900 });
  y -= 20;
  pagina.drawText(`${args.condominioNombre} · ${nombreMes(args.mes)} ${args.anio}`, {
    x: MARGEN,
    y,
    size: 10,
    font: fuente,
    color: gris500,
  });
  y -= 14;
  pagina.drawText(`Emitido ${formatFecha(new Date())} · ${args.filas.length} unidades`, {
    x: MARGEN,
    y,
    size: 8,
    font: fuente,
    color: gris500,
  });
  y -= 20;
  pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 0.75, color: lineaGris });
  y -= 18;

  const cols = [
    { label: "Unidad", x: MARGEN, w: 52 },
    { label: "Residente", x: MARGEN + 56, w: 130 },
    { label: "Total", x: MARGEN + 190, w: 72 },
    { label: "Estado", x: MARGEN + 266, w: 58 },
    { label: "Entrega", x: MARGEN + 328, w: 72 },
    { label: "✓", x: ANCHO - MARGEN - 20, w: 20 },
  ];
  for (const c of cols) {
    pagina.drawText(c.label, { x: c.x, y, size: 8, font: fuenteBold, color: gris500 });
  }
  y -= 14;

  for (const f of args.filas) {
    if (y < MARGEN + 40) break;
    const unidadTxt = f.piso != null ? `${f.numero} (P${f.piso})` : f.numero;
    pagina.drawText(unidadTxt, { x: cols[0].x, y, size: 8, font: fuente, color: gris900 });
    const residente = (f.residenteNombre ?? "—").slice(0, 24);
    pagina.drawText(residente, { x: cols[1].x, y, size: 8, font: fuente, color: gris900 });
    const montoTxt = formatCLP(f.monto);
    pagina.drawText(montoTxt, { x: cols[2].x, y, size: 8, font: fuente, color: gris900 });
    const estadoTxt = f.estado === "PAGADO" ? "Pagado" : f.moroso ? "Moroso" : "Pend.";
    pagina.drawText(estadoTxt, { x: cols[3].x, y, size: 8, font: fuente, color: gris900 });
    pagina.drawText(medioEntregaLabel(f.medioEntrega), { x: cols[4].x, y, size: 8, font: fuente, color: gris900 });
    pagina.drawRectangle({
      x: cols[5].x,
      y: y - 2,
      width: 12,
      height: 12,
      borderColor: lineaGris,
      borderWidth: 0.75,
    });
    y -= 14;
    pagina.drawLine({ start: { x: MARGEN, y: y + 6 }, end: { x: ANCHO - MARGEN, y: y + 6 }, thickness: 0.25, color: lineaGris });
  }

  return doc.save();
}