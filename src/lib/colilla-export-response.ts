import { nombreMes } from "./utils";

export function respuestaPdfColilla(bytes: Uint8Array, nombreArchivo: string): Response {
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
    },
  });
}

export function nombreArchivoColillaIndividual(mes: number, anio: number, unidadNumero: string): string {
  return `colilla-${nombreMes(mes).toLowerCase()}-${anio}-unidad-${unidadNumero}.pdf`;
}

export function nombreArchivoLibroColillas(mes: number, anio: number): string {
  return `colillas-${nombreMes(mes).toLowerCase()}-${anio}.pdf`;
}