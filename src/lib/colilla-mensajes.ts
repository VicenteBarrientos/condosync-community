import { formatCLP, formatFecha, nombreMes } from "./utils";

export type DatosMensajeColilla = {
  residenteNombre: string;
  condominioNombre: string;
  unidadNumero: string;
  mes: number;
  anio: number;
  monto: number;
  fechaVencimiento: Date | string | null;
  colillaUrl?: string | null;
};

function baseUrl(): string {
  return (process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "");
}

export function linkPortalResidente(): string {
  return `${baseUrl()}/portal/login`;
}

export function asuntoColilla(d: DatosMensajeColilla): string {
  return `Colilla de gastos comunes — ${nombreMes(d.mes)} ${d.anio} — Unidad ${d.unidadNumero}`;
}

export function construirMensajeColilla(d: DatosMensajeColilla): string {
  const partes = [
    `Hola ${d.residenteNombre} 👋`,
    "",
    `Adjuntamos la colilla de gastos comunes de ${nombreMes(d.mes)} ${d.anio} ` +
      `del ${d.condominioNombre}, unidad ${d.unidadNumero}.`,
    "",
    `Total a pagar: ${formatCLP(d.monto)}`,
  ];
  if (d.fechaVencimiento) {
    partes.push(`Fecha de vencimiento: ${formatFecha(d.fechaVencimiento)}.`);
  }
  if (d.colillaUrl) {
    partes.push("", `Descargar colilla: ${d.colillaUrl}`);
  }
  partes.push("", `También puedes revisar tu estado de cuenta en: ${linkPortalResidente()}`);
  partes.push("", "Si ya realizó el pago, por favor ignore este mensaje. ¡Muchas gracias!");
  return partes.join("\n");
}