import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatCLP, formatFecha } from "./utils";

export type DesgloseCertificado = { concepto: string; monto: number };

export type CertificadoArgs = {
  condominioNombre: string;
  unidadNumero: string;
  residenteNombre: string | null;
  alDia: boolean;
  deuda: number;
  hayMoroso: boolean;
  desglose: DesgloseCertificado[];
  fechaVencimiento: Date | string | null;
  emitidoPor: string;
};

const MARGEN = 56;
const ANCHO = 612; // carta
const ALTO = 792;

/** Genera el certificado de gastos comunes como PDF real (no print-to-PDF del navegador). */
export async function generarCertificadoPdf(args: CertificadoArgs): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const pagina = doc.addPage([ANCHO, ALTO]);
  const fuente = await doc.embedFont(StandardFonts.Helvetica);
  const fuenteBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const gris900 = rgb(0.11, 0.11, 0.13);
  const gris500 = rgb(0.42, 0.45, 0.5);
  const gris400 = rgb(0.61, 0.64, 0.69);
  const verde = rgb(0.02, 0.45, 0.27);
  const rojo = rgb(0.72, 0.11, 0.11);
  const lineaGris = rgb(0.89, 0.9, 0.92);

  let y = ALTO - MARGEN;

  function texto(
    contenido: string,
    opts: { x?: number; size?: number; font?: typeof fuente; color?: ReturnType<typeof rgb>; maxWidth?: number } = {}
  ) {
    const { x = MARGEN, size = 10, font = fuente, color = gris900, maxWidth = ANCHO - MARGEN * 2 } = opts;
    const palabras = contenido.split(" ");
    let linea = "";
    const lineas: string[] = [];
    for (const palabra of palabras) {
      const prueba = linea ? `${linea} ${palabra}` : palabra;
      if (font.widthOfTextAtSize(prueba, size) > maxWidth && linea) {
        lineas.push(linea);
        linea = palabra;
      } else {
        linea = prueba;
      }
    }
    if (linea) lineas.push(linea);
    for (const l of lineas) {
      pagina.drawText(l, { x, y, size, font, color });
      y -= size * 1.5;
    }
    return lineas.length;
  }

  // Encabezado
  pagina.drawText(args.alDia ? "Certificado de gastos comunes al día" : "Estado de deuda de gastos comunes", {
    x: MARGEN,
    y,
    size: 16,
    font: fuenteBold,
    color: gris900,
  });
  y -= 22;
  pagina.drawText(args.condominioNombre, { x: MARGEN, y, size: 11, font: fuente, color: gris500 });
  y -= 14;
  pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 1, color: lineaGris });
  y -= 28;

  // Cuerpo
  const residenteFrase = args.residenteNombre
    ? `, cuyo residente registrado es ${args.residenteNombre},`
    : ",";
  const cuerpo = args.alDia
    ? `La administración de ${args.condominioNombre} certifica que la unidad ${args.unidadNumero}${residenteFrase} se encuentra al día en el pago de sus gastos comunes a la fecha de emisión de este certificado.`
    : `La administración de ${args.condominioNombre} certifica que la unidad ${args.unidadNumero}${residenteFrase} registra a la fecha una deuda de gastos comunes por un total de ${formatCLP(args.deuda)}${
        args.hayMoroso ? ", que incluye montos vencidos" : ""
      }, según el siguiente detalle:`;
  texto(cuerpo, { size: 11 });
  y -= 10;

  // Tabla de desglose (si aplica)
  if (!args.alDia && args.desglose.length > 0) {
    pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 1, color: lineaGris });
    y -= 18;
    for (const fila of args.desglose) {
      pagina.drawText(fila.concepto, { x: MARGEN, y, size: 10, font: fuente, color: gris900 });
      const montoTxt = formatCLP(fila.monto);
      const anchoMonto = fuenteBold.widthOfTextAtSize(montoTxt, 10);
      pagina.drawText(montoTxt, { x: ANCHO - MARGEN - anchoMonto, y, size: 10, font: fuenteBold, color: gris900 });
      y -= 16;
      pagina.drawLine({ start: { x: MARGEN, y: y + 5 }, end: { x: ANCHO - MARGEN, y: y + 5 }, thickness: 0.5, color: lineaGris });
    }
    y -= 4;
    pagina.drawText("Total", { x: MARGEN, y, size: 11, font: fuenteBold, color: gris900 });
    const totalTxt = formatCLP(args.deuda);
    const anchoTotal = fuenteBold.widthOfTextAtSize(totalTxt, 11);
    pagina.drawText(totalTxt, {
      x: ANCHO - MARGEN - anchoTotal,
      y,
      size: 11,
      font: fuenteBold,
      color: args.deuda > 0 ? rojo : verde,
    });
    y -= 22;

    if (args.fechaVencimiento) {
      texto(`Vencimiento del período: ${formatFecha(args.fechaVencimiento)}.`, { size: 9, color: gris400 });
      y -= 6;
    }
  } else if (args.alDia) {
    y -= 4;
  }

  // Pie
  y -= 20;
  texto(`Emitido el ${formatFecha(new Date())} por ${args.emitidoPor} vía CondoSync.`, { size: 9, color: gris400 });
  texto(
    "Este documento refleja los registros de la administración a la fecha de emisión y no reemplaza certificados que requieran firma notarial.",
    { size: 9, color: gris400 }
  );

  // Firma
  const yFirma = 130;
  pagina.drawLine({ start: { x: ANCHO / 2 - 100, y: yFirma }, end: { x: ANCHO / 2 + 100, y: yFirma }, thickness: 1, color: lineaGris });
  const firmaTxt = "Firma administración";
  const anchoFirma = fuente.widthOfTextAtSize(firmaTxt, 9);
  pagina.drawText(firmaTxt, { x: ANCHO / 2 - anchoFirma / 2, y: yFirma - 14, size: 9, font: fuente, color: gris400 });

  return doc.save();
}
