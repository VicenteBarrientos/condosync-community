import { formatCLP, formatFecha, nombreMes, telefonoParaWhatsApp } from "./utils";

export type DatosAviso = {
  residenteNombre: string;
  condominioNombre: string;
  unidadNumero: string;
  mes: number;
  anio: number;
  monto: number;
  // Desglose del total (0 si no aplica). Si fondo/saldo/interés/multas son 0, el aviso muestra solo el monto.
  montoCuota?: number;
  montoFondo?: number;
  saldoAnterior?: number;
  interes?: number;
  montoMultas?: number;
  fechaVencimiento: Date | string | null;
  banco?: string | null;
  tipoCuenta?: string | null;
  numeroCuenta?: string | null;
  nombreTitular?: string | null;
  rutTitular?: string | null;
};

function bloqueDatosPago(d: DatosAviso): string {
  if (!d.numeroCuenta) {
    return "Por favor coordine el pago con la administración.";
  }
  const lineas = ["Datos para transferir:"];
  if (d.banco) lineas.push(`Banco: ${d.banco}`);
  if (d.tipoCuenta) lineas.push(`${d.tipoCuenta} N° ${d.numeroCuenta}`);
  else lineas.push(`Cuenta N° ${d.numeroCuenta}`);
  if (d.nombreTitular) lineas.push(`Titular: ${d.nombreTitular}`);
  if (d.rutTitular) lineas.push(`RUT: ${d.rutTitular}`);
  return lineas.join("\n");
}

/** Desglose del total como en la columna final de las planillas. null si el total es solo la cuota. */
function bloqueDesglose(d: DatosAviso): string[] | null {
  const fondo = d.montoFondo ?? 0;
  const saldo = d.saldoAnterior ?? 0;
  const interes = d.interes ?? 0;
  const multas = d.montoMultas ?? 0;
  if (fondo === 0 && saldo === 0 && interes === 0 && multas === 0) return null;

  const lineas = ["Detalle:", `• Gasto común del mes: ${formatCLP(d.montoCuota ?? d.monto)}`];
  if (fondo > 0) lineas.push(`• Fondo de reserva: ${formatCLP(fondo)}`);
  if (saldo > 0) lineas.push(`• Saldo anterior: ${formatCLP(saldo)}`);
  if (interes > 0) lineas.push(`• Interés por mora: ${formatCLP(interes)}`);
  if (multas > 0) lineas.push(`• Multas: ${formatCLP(multas)}`);
  lineas.push(`Total a pagar: ${formatCLP(d.monto)}`);
  return lineas;
}

/** Mensaje de recordatorio de pago, en español de Chile, amigable. Compartido por WhatsApp y email. */
export function construirMensajeMoroso(d: DatosAviso): string {
  const partes = [
    `Hola ${d.residenteNombre} 👋`,
    "",
    `Le recordamos el pago de los gastos comunes de ${nombreMes(d.mes)} ${d.anio} ` +
      `del ${d.condominioNombre}, unidad ${d.unidadNumero}.`,
    "",
  ];
  const desglose = bloqueDesglose(d);
  if (desglose) {
    partes.push(...desglose);
  } else {
    partes.push(`Monto: ${formatCLP(d.monto)}`);
  }
  if (d.fechaVencimiento) {
    partes.push(`Venció el ${formatFecha(d.fechaVencimiento)}.`);
  }
  partes.push("", bloqueDatosPago(d), "");
  partes.push("Si ya realizó el pago, por favor ignore este mensaje. ¡Muchas gracias!");
  partes.push("", `Revisa tu estado de cuenta y avisos en: ${baseUrlPortal()}/portal/login`);
  return partes.join("\n");
}

function baseUrlPortal(): string {
  return (process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "");
}

/** Asunto del email de recordatorio. */
export function asuntoMoroso(d: DatosAviso): string {
  return `Recordatorio de gastos comunes — ${nombreMes(d.mes)} ${d.anio} — Unidad ${d.unidadNumero}`;
}

/**
 * Link wa.me con el mensaje pre-armado. Devuelve null si el residente no tiene teléfono válido.
 * Al abrirlo, WhatsApp queda listo para enviar (la admin confirma el envío).
 */
export function linkWhatsApp(telefono: string | null | undefined, mensaje: string): string | null {
  const numero = telefonoParaWhatsApp(telefono);
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}
