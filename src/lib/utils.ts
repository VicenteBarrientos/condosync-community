import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Formatea un monto CLP: 45000 -> "$45.000". */
export function formatCLP(amount: number): string {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    minimumFractionDigits: 0,
  }).format(amount);
}

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

/** Nombre completo del mes (1-12): 7 -> "Julio". */
export function nombreMes(mes: number): string {
  return MESES[mes - 1] ?? "";
}

/** Nombre abreviado del mes (1-12): 7 -> "Jul". */
export function nombreMesCorto(mes: number): string {
  return (MESES[mes - 1] ?? "").slice(0, 3);
}

/** Fecha legible en español de Chile: Date -> "10 jul 2026". Fija la zona a America/Santiago
 *  para que una fecha guardada en UTC no se muestre corrida un día. */
export function formatFecha(fecha: Date | string): string {
  return new Intl.DateTimeFormat("es-CL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Santiago",
  }).format(new Date(fecha));
}

/** Medianoche UTC del día de HOY en Chile — para comparar/filtrar contra columnas @db.Date.
 *  Usar `new Date(Date.now() - 24h)` corre el límite en la tarde-noche chilena (UTC-3/-4). */
export function hoyChileUTC(): Date {
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());
  return new Date(`${hoy}T00:00:00.000Z`);
}

/** Fecha de DÍA COMPLETO (columnas @db.Date, guardadas como medianoche UTC): se formatea en UTC.
 *  Usar formatFecha() aquí correría el día hacia atrás en Chile. */
export function formatFechaDia(fecha: Date | string): string {
  return new Intl.DateTimeFormat("es-CL", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(fecha));
}

type CobroConPeriodo = {
  monto: number;
  estado: "PENDIENTE" | "PAGADO";
  gastoComun: { mes: number; anio: number };
};

/**
 * Deuda vigente de una unidad bajo el modelo de arrastre: el ÚLTIMO cobro emitido ya
 * incluye los saldos e intereses de los meses anteriores impagos, así que la deuda real
 * es su monto si está PENDIENTE (y 0 si está PAGADO — el pago cubrió también el arrastre).
 * Sumar todos los cobros pendientes DUPLICARÍA la deuda arrastrada.
 */
export function deudaVigente(cobros: CobroConPeriodo[]): number {
  if (cobros.length === 0) return 0;
  const ultimo = cobros.reduce((a, b) =>
    b.gastoComun.anio * 100 + b.gastoComun.mes > a.gastoComun.anio * 100 + a.gastoComun.mes ? b : a
  );
  return ultimo.estado === "PENDIENTE" ? ultimo.monto : 0;
}

/**
 * Un cobro es moroso si está pendiente y su gasto común ya venció.
 * Si no hay fecha de vencimiento, se considera solo "pendiente" (no moroso).
 */
export function esMoroso(
  estado: "PENDIENTE" | "PAGADO",
  fechaVencimiento: Date | string | null | undefined,
  ahora: Date = new Date()
): boolean {
  if (estado !== "PENDIENTE") return false;
  if (!fechaVencimiento) return false;
  return new Date(fechaVencimiento) < ahora;
}

/**
 * Normaliza un teléfono chileno para links wa.me (solo dígitos, con código país 56).
 * "+56 9 1234 5678" -> "56912345678". Devuelve null si no hay teléfono utilizable.
 */
export function telefonoParaWhatsApp(telefono: string | null | undefined): string | null {
  if (!telefono) return null;
  let digits = telefono.replace(/\D/g, "");
  if (digits.length === 0) return null;
  // Si viene sin código país (9 dígitos partiendo en 9), anteponer 56.
  if (digits.length === 9 && digits.startsWith("9")) digits = "56" + digits;
  return digits;
}
