export type FormState = { error?: string; ok?: boolean };

export const initialFormState: FormState = {};

export type ImportState = {
  error?: string;
  ok?: boolean;
  creados?: number;
  actualizados?: number;
  erroresFilas?: { fila: number; error: string }[];
};

export const initialImportState: ImportState = {};

export type IAInterpretarState = {
  error?: string;
  ok?: boolean;
  /** Propuesta interpretada (JSON.stringify de PropuestaImportacion), para mostrar la
   *  vista previa y reenviarla tal cual al confirmar (no se re-interpreta el archivo). */
  propuestaJson?: string;
};

export const initialIAInterpretarState: IAInterpretarState = {};

export type IAConfirmarState = {
  error?: string;
  ok?: boolean;
  unidadesCreadas?: number;
  unidadesActualizadas?: number;
  esquemaCreado?: boolean;
  gastoCreado?: boolean;
  gastosCreados?: number;
  advertencias?: string[];
};

export const initialIAConfirmarState: IAConfirmarState = {};

export type CodigoAccesoState = {
  error?: string;
  ok?: boolean;
  codigo?: string;
  expira?: string; // ISO date, para mostrarla formateada en el cliente
};

export const initialCodigoAccesoState: CodigoAccesoState = {};

/** Lee un string de FormData, recortado. Devuelve "" si no existe. */
export function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

/** Lee un entero de FormData o null si vacío/invalid. */
export function intOrNull(formData: FormData, key: string): number | null {
  const v = str(formData, key);
  if (v === "") return null;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
}

/** Lee un número decimal de FormData o null si vacío/invalid (para m², no trunca decimales). */
export function floatOrNull(formData: FormData, key: string): number | null {
  const v = str(formData, key);
  if (v === "") return null;
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

/** Validación simple de email (suficiente para el MVP). */
export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
