import type { MedioEntrega } from "@prisma/client";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, type PDFImage, type PDFPage, type PDFFont, rgb } from "pdf-lib";
import { bytesLogoColillaPng } from "./colilla-logo";
import type { PartidaGrupoColilla } from "./colilla-partidas";
import { bytesDesdeUrlFirma } from "./firma-admin";
import { formatCLP, formatFecha, nombreMes } from "./utils";

export type ColillaArgs = {
  cobroId?: string;
  condominio: {
    nombre: string;
    direccion: string;
    comuna: string;
    rutTitular: string | null;
    banco: string | null;
    tipoCuenta: string | null;
    numeroCuenta: string | null;
    nombreTitular: string | null;
  };
  gasto: {
    mes: number;
    anio: number;
    fechaVencimiento: Date | string | null;
  };
  unidad: {
    numero: string;
    piso: number | null;
  };
  residenteNombre: string | null;
  medioEntrega?: MedioEntrega;
  coeficientePct: string | null;
  cobro: {
    montoCuota: number;
    montoFondo: number;
    saldoAnterior: number;
    interes: number;
    montoMultas: number;
    monto: number;
    estado: "PAGADO" | "PENDIENTE";
  };
  partidasPorCategoria: { categoria: string; total: number }[];
  partidasAgrupadas: PartidaGrupoColilla[];
  multasDetalle?: { motivo: string; monto: number }[];
  totalPartidas: number;
  emitidoEn: Date;
  linkPagoQr?: string | null;
  /** URL de firma a mostrar (null = solo línea). Demo o subida por el admin. */
  firmaUrl?: string | null;
};

// Carta US: 612×792 pt. Márgenes ~0.7" + un solo eje de contenido (sin
// MARGEN+8/+10/+14 mezclados) para que coincida con el previsualizador HTML.
const MARGEN = 50;
const ANCHO = 612;
const ALTO = 792;
const ANCHO_UTIL = ANCHO - MARGEN * 2;
const X0 = MARGEN;
const X1 = ANCHO - MARGEN;
/** Altura del pie (legal + QR + firma). Contenido no baja de aquí. */
const FOOTER_H = 118;
const Y_PIE = MARGEN + FOOTER_H + 10;
const X_MONTO = X1;
/** Bloque firma (derecha del pie). */
const FIRMA_W = 168;
const FIRMA_H = 54;

const navy = rgb(0.06, 0.12, 0.28);
const accent = rgb(0.15, 0.55, 0.95);
const surface = rgb(0.97, 0.98, 0.99);
const surfaceAlt = rgb(0.94, 0.96, 0.98);
const gris900 = rgb(0.11, 0.13, 0.17);
const gris700 = rgb(0.28, 0.33, 0.4);
const gris500 = rgb(0.45, 0.5, 0.58);
const gris400 = rgb(0.62, 0.67, 0.74);
const gris200 = rgb(0.88, 0.9, 0.93);
const verde = rgb(0.05, 0.55, 0.35);
const ambar = rgb(0.75, 0.45, 0.05);
const lineaGris = rgb(0.9, 0.92, 0.95);
const blanco = rgb(1, 1, 1);

type Fuentes = { regular: PDFFont; bold: PDFFont };
type Color = ReturnType<typeof rgb>;

function ultimoDiaMes(mes: number, anio: number): number {
  return new Date(anio, mes, 0).getDate();
}

function rangoPeriodo(mes: number, anio: number): string {
  const mesNombre = nombreMes(mes).toLowerCase();
  return `1 ${mesNombre} – ${ultimoDiaMes(mes, anio)} ${mesNombre} ${anio}`;
}

function folioColilla(mes: number, anio: number, unidadNumero: string): string {
  return `${mes}-${anio}-${unidadNumero}`;
}

function truncar(texto: string, font: PDFFont, size: number, maxWidth: number): string {
  if (font.widthOfTextAtSize(texto, size) <= maxWidth) return texto;
  let t = texto;
  while (t.length > 3 && font.widthOfTextAtSize(`${t}…`, size) > maxWidth) {
    t = t.slice(0, -1);
  }
  return `${t}…`;
}

class LienzoColilla {
  private y: number;

  constructor(
    private pagina: PDFPage,
    private fuentes: Fuentes,
    private logoPng?: PDFImage,
    private firmaImg?: PDFImage | null
  ) {
    this.y = ALTO - MARGEN;
  }

  private hayEspacio(min: number): boolean {
    return this.y - min >= Y_PIE;
  }

  private textoEn(
    contenido: string,
    x: number,
    y: number,
    opts: { size?: number; font?: PDFFont; color?: Color; maxWidth?: number } = {}
  ) {
    const { size = 8, font = this.fuentes.regular, color = gris900, maxWidth = ANCHO_UTIL } = opts;
    const palabras = contenido.split(" ");
    let linea = "";
    let cy = y;
    for (const palabra of palabras) {
      const prueba = linea ? `${linea} ${palabra}` : palabra;
      if (font.widthOfTextAtSize(prueba, size) > maxWidth && linea) {
        this.pagina.drawText(linea, { x, y: cy, size, font, color });
        cy -= size * 1.3;
        linea = palabra;
      } else {
        linea = prueba;
      }
    }
    if (linea) this.pagina.drawText(linea, { x, y: cy, size, font, color });
    return cy;
  }

  private texto(
    contenido: string,
    opts: { x?: number; size?: number; font?: PDFFont; color?: Color; maxWidth?: number; lineHeight?: number } = {}
  ) {
    const {
      x = X0,
      size = 8,
      font = this.fuentes.regular,
      color = gris900,
      maxWidth = ANCHO_UTIL,
      lineHeight = 1.35,
    } = opts;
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
      if (!this.hayEspacio(size * 2)) break;
      this.pagina.drawText(l, { x, y: this.y, size, font, color });
      this.y -= size * lineHeight;
    }
  }

  private tituloSeccion(titulo: string) {
    if (!this.hayEspacio(22)) return;
    this.y -= 10;
    this.pagina.drawText(titulo.toUpperCase(), {
      x: X0,
      y: this.y,
      size: 7,
      font: this.fuentes.bold,
      color: gris400,
    });
    this.y -= 14;
  }

  private encabezadoTabla() {
    if (!this.hayEspacio(16)) return;
    this.pagina.drawLine({
      start: { x: X0, y: this.y },
      end: { x: X1, y: this.y },
      thickness: 0.5,
      color: lineaGris,
    });
    this.y -= 11;
    this.pagina.drawText("Concepto", {
      x: X0,
      y: this.y,
      size: 6.5,
      font: this.fuentes.bold,
      color: gris400,
    });
    const montoLbl = "Monto";
    const montoW = this.fuentes.bold.widthOfTextAtSize(montoLbl, 6.5);
    this.pagina.drawText(montoLbl, {
      x: X_MONTO - montoW,
      y: this.y,
      size: 6.5,
      font: this.fuentes.bold,
      color: gris400,
    });
    this.y -= 13;
  }

  private filaMonto(
    izq: string,
    der: string,
    opts: {
      size?: number;
      bold?: boolean;
      indent?: number;
      total?: boolean;
      sub?: boolean;
      categoria?: boolean;
    } = {}
  ) {
    if (!this.hayEspacio(14)) return;
    const size = opts.size ?? 8;
    const indent = opts.indent ?? 0;
    const padX = 6;
    const x = X0 + padX + indent;
    const rowH = size * 1.65;

    if (opts.total || opts.categoria) {
      this.pagina.drawRectangle({
        x: X0,
        y: this.y - rowH + 5,
        width: ANCHO_UTIL,
        height: rowH + 2,
        color: opts.total ? surfaceAlt : surface,
        ...(opts.total ? { borderColor: gris200, borderWidth: 0.6 } : {}),
      });
    }

    const fontIzq = opts.bold || opts.total || opts.categoria ? this.fuentes.bold : this.fuentes.regular;
    const fontDer = opts.bold || opts.total ? this.fuentes.bold : this.fuentes.regular;
    const colorIzq = opts.categoria ? gris500 : opts.sub ? gris500 : gris700;
    const colorDer = gris900;

    const maxIzq = ANCHO_UTIL - 100 - indent - padX;
    const izqTxt = truncar(izq, fontIzq, size, maxIzq);
    this.pagina.drawText(izqTxt, { x, y: this.y, size, font: fontIzq, color: colorIzq });
    const derW = fontDer.widthOfTextAtSize(der, size);
    this.pagina.drawText(der, {
      x: X_MONTO - derW - padX,
      y: this.y,
      size,
      font: fontDer,
      color: colorDer,
    });
    this.y -= rowH;
  }

  render(args: ColillaArgs) {
    const { condominio, gasto, unidad, cobro } = args;
    const periodo = `${nombreMes(gasto.mes)} ${gasto.anio}`;
    const folio = folioColilla(gasto.mes, gasto.anio, unidad.numero);
    const pagado = cobro.estado === "PAGADO";

    // —— Encabezado (paridad HTML): fila marca → título debajo → línea ——
    // Antes el título compartía X/Y con el logo y se solapaba.
    const logoSize = 22;
    const brandTop = ALTO - MARGEN;
    if (this.logoPng) {
      this.pagina.drawImage(this.logoPng, {
        x: X0,
        y: brandTop - logoSize,
        width: logoSize,
        height: logoSize,
      });
    }
    // Baseline centrada respecto al logo (~logo mid − 3)
    this.pagina.drawText("CondoSync", {
      x: X0 + logoSize + 7,
      y: brandTop - logoSize / 2 - 3,
      size: 8,
      font: this.fuentes.regular,
      color: gris500,
    });
    const folioTxt = `Folio ${folio}`;
    const folioW = this.fuentes.regular.widthOfTextAtSize(folioTxt, 7);
    this.pagina.drawText(folioTxt, {
      x: X1 - folioW,
      y: brandTop - logoSize / 2 - 3,
      size: 7,
      font: this.fuentes.regular,
      color: gris400,
    });

    // Título claramente debajo de la fila de marca (gap ~14 pt)
    const titleY = brandTop - logoSize - 18;
    this.pagina.drawText(`Gasto común · ${periodo}`, {
      x: X0,
      y: titleY,
      size: 14,
      font: this.fuentes.bold,
      color: gris900,
    });

    this.y = titleY - 12;
    this.pagina.drawLine({
      start: { x: X0, y: this.y },
      end: { x: X1, y: this.y },
      thickness: 0.75,
      color: lineaGris,
    });
    this.y -= 16;

    // —— Meta edificio / unidad ——
    const colW = (ANCHO_UTIL - 16) / 2;
    const colMid = X0 + colW + 16;
    const yMeta = this.y;
    this.textoEn(condominio.nombre, X0, yMeta, { size: 9, font: this.fuentes.bold, maxWidth: colW });
    let yL = yMeta - 13;
    yL = this.textoEn(`${condominio.direccion}, ${condominio.comuna}`, X0, yL, {
      size: 7.5,
      color: gris500,
      maxWidth: colW,
    });
    if (condominio.rutTitular) {
      yL = this.textoEn(`RUT ${condominio.rutTitular}`, X0, yL - 3, {
        size: 7,
        color: gris400,
        maxWidth: colW,
      });
    }

    const unidadTxt =
      unidad.piso != null ? `Unidad ${unidad.numero} · Piso ${unidad.piso}` : `Unidad ${unidad.numero}`;
    this.pagina.drawText(unidadTxt, { x: colMid, y: yMeta, size: 9, font: this.fuentes.bold, color: gris900 });
    let yR = yMeta - 13;
    if (args.residenteNombre) {
      this.pagina.drawText(truncar(args.residenteNombre, this.fuentes.regular, 7.5, colW), {
        x: colMid,
        y: yR,
        size: 7.5,
        font: this.fuentes.regular,
        color: gris700,
      });
      yR -= 12;
    }
    if (args.coeficientePct) {
      this.pagina.drawText(`Coef. ${args.coeficientePct}`, {
        x: colMid,
        y: yR,
        size: 7,
        font: this.fuentes.regular,
        color: gris500,
      });
      yR -= 11;
    }
    this.pagina.drawText(rangoPeriodo(gasto.mes, gasto.anio), {
      x: colMid,
      y: yR,
      size: 7,
      font: this.fuentes.regular,
      color: gris400,
    });
    yR -= 10;

    this.y = Math.min(yL, yR) - 14;

    // —— Total (caja más alta: emitido ya no choca con el borde) ——
    const totalH = 58;
    const totalBottom = this.y - totalH;
    this.pagina.drawRectangle({
      x: X0,
      y: totalBottom,
      width: ANCHO_UTIL,
      height: totalH,
      color: surface,
      borderColor: lineaGris,
      borderWidth: 0.75,
    });
    this.pagina.drawRectangle({
      x: X0,
      y: totalBottom,
      width: 3.5,
      height: totalH,
      color: accent,
    });

    const tx = X0 + 14;
    this.pagina.drawText("TOTAL A PAGAR", {
      x: tx,
      y: this.y - 14,
      size: 6.5,
      font: this.fuentes.bold,
      color: gris400,
    });
    this.pagina.drawText(formatCLP(cobro.monto), {
      x: tx,
      y: this.y - 34,
      size: 18,
      font: this.fuentes.bold,
      color: pagado ? verde : gris900,
    });
    this.pagina.drawText(`Emitido ${formatFecha(args.emitidoEn)}`, {
      x: tx,
      y: this.y - 48,
      size: 6.5,
      font: this.fuentes.regular,
      color: gris400,
    });

    const estadoTxt = pagado ? "Pagado" : "Pendiente";
    const estadoColor = pagado ? verde : ambar;
    const estadoW = this.fuentes.bold.widthOfTextAtSize(estadoTxt, 8);
    this.pagina.drawText(estadoTxt, {
      x: X1 - 12 - estadoW,
      y: this.y - 20,
      size: 8,
      font: this.fuentes.bold,
      color: estadoColor,
    });
    if (gasto.fechaVencimiento) {
      const venceTxt = `Vence ${formatFecha(gasto.fechaVencimiento)}`;
      const venceW = this.fuentes.regular.widthOfTextAtSize(venceTxt, 7);
      this.pagina.drawText(venceTxt, {
        x: X1 - 12 - venceW,
        y: this.y - 34,
        size: 7,
        font: this.fuentes.regular,
        color: gris500,
      });
    }

    this.y = totalBottom - 8;

    // —— Detalle cobro ——
    this.tituloSeccion("Detalle de su cobro");
    this.encabezadoTabla();
    this.filaMonto("Gasto común del mes (cuota base)", formatCLP(cobro.montoCuota));
    if (cobro.montoFondo > 0) this.filaMonto("Fondo de reserva", formatCLP(cobro.montoFondo));
    if (cobro.saldoAnterior > 0) this.filaMonto("Saldo anterior impago", formatCLP(cobro.saldoAnterior));
    if (cobro.interes > 0) this.filaMonto("Interés por mora", formatCLP(cobro.interes));
    if (cobro.montoMultas > 0) {
      const multas = args.multasDetalle ?? [];
      this.filaMonto("Multas", formatCLP(cobro.montoMultas));
      for (const m of multas) {
        this.filaMonto(m.motivo, formatCLP(m.monto), { size: 7.5, indent: 10, sub: true });
      }
    }
    this.filaMonto("Total su unidad", formatCLP(cobro.monto), { bold: true, total: true });

    // —— Gastos edificio ——
    this.tituloSeccion("Gastos del edificio");
    if (args.partidasAgrupadas.length === 0) {
      this.texto("Sin partidas registradas para este período.", { size: 8, color: gris400 });
    } else {
      this.encabezadoTabla();
      let partidasOmitidas = 0;
      for (const grupo of args.partidasAgrupadas) {
        if (!this.hayEspacio(36)) {
          partidasOmitidas += grupo.items.length + 1;
          continue;
        }
        this.filaMonto(grupo.categoria, formatCLP(grupo.subtotal), { categoria: true, size: 7.5 });
        for (const item of grupo.items) {
          if (!this.hayEspacio(12)) {
            partidasOmitidas++;
            continue;
          }
          this.filaMonto(item.descripcion, formatCLP(item.monto), { size: 7.5, indent: 8, sub: true });
        }
      }
      this.filaMonto("Total gasto común edificio", formatCLP(args.totalPartidas), { bold: true, total: true });
      if (partidasOmitidas > 0) {
        this.texto(`(${partidasOmitidas} líneas omitidas por espacio — consulte el portal)`, {
          size: 6.5,
          color: gris400,
        });
      }
    }

    // —— Resumen categorías ——
    if (args.partidasPorCategoria.length > 1 && this.hayEspacio(50)) {
      this.tituloSeccion("Resumen por categoría");
      this.encabezadoTabla();
      for (const cat of args.partidasPorCategoria) {
        this.filaMonto(cat.categoria, formatCLP(cat.total), { size: 7.5 });
      }
    }

    // —— Pago ——
    if (this.hayEspacio(72)) {
      this.tituloSeccion("Instrucciones de pago");
      const pagoH = condominio.numeroCuenta ? 72 : 30;
      this.pagina.drawRectangle({
        x: X0,
        y: this.y - pagoH,
        width: ANCHO_UTIL,
        height: pagoH,
        color: surface,
        borderColor: lineaGris,
        borderWidth: 0.75,
      });
      const px = X0 + 12;
      let py = this.y - 14;
      if (!condominio.numeroCuenta) {
        this.pagina.drawText("Coordine el pago con la administración del edificio.", {
          x: px,
          y: py,
          size: 8,
          font: this.fuentes.regular,
          color: gris500,
        });
      } else {
        if (condominio.banco) {
          this.pagina.drawText(`Banco: ${condominio.banco}`, {
            x: px,
            y: py,
            size: 8,
            font: this.fuentes.regular,
            color: gris700,
          });
          py -= 12;
        }
        const cuentaTxt = condominio.tipoCuenta
          ? `${condominio.tipoCuenta} N° ${condominio.numeroCuenta}`
          : `Cuenta N° ${condominio.numeroCuenta}`;
        this.pagina.drawText(cuentaTxt, {
          x: px,
          y: py,
          size: 8.5,
          font: this.fuentes.bold,
          color: gris900,
        });
        py -= 12;
        if (condominio.nombreTitular) {
          this.pagina.drawText(`Titular: ${condominio.nombreTitular}`, {
            x: px,
            y: py,
            size: 7.5,
            font: this.fuentes.regular,
            color: gris700,
          });
          py -= 11;
        }
        if (condominio.rutTitular) {
          this.pagina.drawText(`RUT titular: ${condominio.rutTitular}`, {
            x: px,
            y: py,
            size: 7.5,
            font: this.fuentes.regular,
            color: gris700,
          });
          py -= 11;
        }
        this.pagina.drawText("Envíe el comprobante a la administración tras pagar.", {
          x: px,
          y: py,
          size: 7,
          font: this.fuentes.regular,
          color: gris400,
        });
      }
      this.y -= pagoH + 8;
      if (gasto.fechaVencimiento) {
        this.texto(`Fecha límite de pago: ${formatFecha(gasto.fechaVencimiento)}`, {
          size: 7.5,
          color: gris700,
          font: this.fuentes.bold,
        });
      }
    }
  }

  async dibujarQr(args: ColillaArgs, doc: PDFDocument) {
    if (!args.linkPagoQr || args.cobro.estado === "PAGADO") return;
    try {
      const png = await QRCode.toBuffer(args.linkPagoQr, { width: 96, margin: 1 });
      const img = await doc.embedPng(png);
      const size = 48;
      const pad = 5;
      const box = size + pad * 2;
      // Columna central del pie (entre legal y firma).
      const midLeft = X0 + 168;
      const midRight = X1 - FIRMA_W - 12;
      const midW = Math.max(box, midRight - midLeft);
      const x = midLeft + (midW - box) / 2;
      const y = MARGEN + 28;
      this.pagina.drawRectangle({
        x,
        y,
        width: box,
        height: box + 12,
        color: blanco,
        borderColor: lineaGris,
        borderWidth: 0.75,
      });
      this.pagina.drawImage(img, { x: x + pad, y: y + pad + 8, width: size, height: size });
      const lbl = "Pagar en línea";
      const lblW = this.fuentes.bold.widthOfTextAtSize(lbl, 6);
      this.pagina.drawText(lbl, {
        x: x + box / 2 - lblW / 2,
        y: y + 3,
        size: 6,
        font: this.fuentes.bold,
        color: navy,
      });
    } catch {
      // QR opcional
    }
  }

  private pieFijo() {
    // Pie en 3 columnas equilibradas: legal | (QR) | firma.
    const yBase = MARGEN;
    const ySep = yBase + FOOTER_H;
    this.pagina.drawLine({
      start: { x: X0, y: ySep },
      end: { x: X1, y: ySep },
      thickness: 0.5,
      color: lineaGris,
    });

    // —— Izquierda: marca + legal (centrado vertical en el pie) ——
    const logoSmall = 14;
    const legalTop = yBase + 52;
    if (this.logoPng) {
      this.pagina.drawImage(this.logoPng, {
        x: X0,
        y: legalTop + 10,
        width: logoSmall,
        height: logoSmall,
      });
    }
    this.pagina.drawText("CondoSync", {
      x: X0 + logoSmall + 5,
      y: legalTop + 14,
      size: 7.5,
      font: this.fuentes.bold,
      color: gris500,
    });
    this.pagina.drawText("Ley 21.442 · Copropiedad Inmobiliaria", {
      x: X0,
      y: legalTop - 4,
      size: 6.5,
      font: this.fuentes.regular,
      color: gris400,
    });
    this.pagina.drawText("Portal de residentes · estado de cuenta", {
      x: X0,
      y: legalTop - 15,
      size: 6.5,
      font: this.fuentes.regular,
      color: gris400,
    });

    // —— Derecha: firma con aire (imagen → línea → etiqueta) ——
    const fx = X1 - FIRMA_W;
    const labelY = yBase + 14;
    const lineY = labelY + 14;
    const imgBottom = lineY + 6;
    if (this.firmaImg) {
      const maxW = FIRMA_W;
      const maxH = FIRMA_H;
      const iw = this.firmaImg.width;
      const ih = this.firmaImg.height;
      const scale = Math.min(maxW / iw, maxH / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      this.pagina.drawImage(this.firmaImg, {
        x: fx + (FIRMA_W - dw) / 2,
        y: imgBottom,
        width: dw,
        height: dh,
      });
    }
    this.pagina.drawLine({
      start: { x: fx, y: lineY },
      end: { x: X1, y: lineY },
      thickness: 0.6,
      color: gris200,
    });
    const firmaTxt = "Firma administración";
    const firmaTxtW = this.fuentes.regular.widthOfTextAtSize(firmaTxt, 7);
    this.pagina.drawText(firmaTxt, {
      x: fx + (FIRMA_W - firmaTxtW) / 2,
      y: labelY,
      size: 7,
      font: this.fuentes.regular,
      color: gris400,
    });
  }

  async renderCompleto(args: ColillaArgs, doc: PDFDocument) {
    this.render(args);
    await this.dibujarQr(args, doc);
    this.pieFijo();
  }
}

async function crearFuentes(doc: PDFDocument): Promise<Fuentes> {
  return {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
  };
}

type RecursosColilla = {
  fuentes: Fuentes;
  logoPng?: PDFImage;
  /** Cache de firmas embebidas por URL (libro multi-página). */
  firmas: Map<string, PDFImage | null>;
};

async function crearRecursosColilla(doc: PDFDocument): Promise<RecursosColilla> {
  const [fuentes, logoBytes] = await Promise.all([crearFuentes(doc), bytesLogoColillaPng()]);
  const logoPng = logoBytes ? await doc.embedPng(logoBytes) : undefined;
  return { fuentes, logoPng, firmas: new Map() };
}

async function resolverFirmaImg(
  doc: PDFDocument,
  recursos: RecursosColilla,
  firmaUrl: string | null | undefined
): Promise<PDFImage | null> {
  if (!firmaUrl) return null;
  if (recursos.firmas.has(firmaUrl)) return recursos.firmas.get(firmaUrl) ?? null;
  const loaded = await bytesDesdeUrlFirma(firmaUrl);
  if (!loaded) {
    recursos.firmas.set(firmaUrl, null);
    return null;
  }
  try {
    const img =
      loaded.kind === "jpg" ? await doc.embedJpg(loaded.bytes) : await doc.embedPng(loaded.bytes);
    recursos.firmas.set(firmaUrl, img);
    return img;
  } catch {
    recursos.firmas.set(firmaUrl, null);
    return null;
  }
}

export async function agregarPaginaColilla(
  doc: PDFDocument,
  args: ColillaArgs,
  recursos?: RecursosColilla
) {
  const r = recursos ?? (await crearRecursosColilla(doc));
  const firmaImg = await resolverFirmaImg(doc, r, args.firmaUrl);
  const pagina = doc.addPage([ANCHO, ALTO]);
  await new LienzoColilla(pagina, r.fuentes, r.logoPng ?? undefined, firmaImg).renderCompleto(
    args,
    doc
  );
  return r;
}

export async function generarColillaPdf(args: ColillaArgs): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  await agregarPaginaColilla(doc, args);
  return doc.save();
}

export async function generarLibroColillasPdf(colillas: ColillaArgs[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const recursos = await crearRecursosColilla(doc);
  for (const colilla of colillas) {
    await agregarPaginaColilla(doc, colilla, recursos);
  }
  return doc.save();
}