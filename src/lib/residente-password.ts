import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "crypto";

const ALFABETO_CODIGO = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // sin 0/O/1/I/L, para leerlo en voz alta sin ambigüedad
export const CODIGO_ACCESO_DIAS = 7;

/** Código de invitación legible tipo "7F3K-9XQ2", que el administrador genera y comparte a mano. */
export function generarCodigoAcceso(): string {
  const chars = Array.from({ length: 8 }, () => ALFABETO_CODIGO[randomInt(ALFABETO_CODIGO.length)]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

/** Normaliza un código ingresado por el usuario para comparar (mayúsculas, sin espacios). */
export function normalizarCodigo(codigo: string): string {
  return codigo.trim().toUpperCase().replace(/\s+/g, "");
}

/** Hashea una contraseña con scrypt (salt aleatorio); formato de guardado: "salt:hash", ambos hex. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

/** Verifica una contraseña contra el hash guardado. Comparación en tiempo constante. */
export function verificarPassword(password: string, passwordHash: string): boolean {
  const [salt, hash] = passwordHash.split(":");
  if (!salt || !hash) return false;
  const hashIntentado = scryptSync(password, salt, 64);
  const hashGuardado = Buffer.from(hash, "hex");
  if (hashIntentado.length !== hashGuardado.length) return false;
  return timingSafeEqual(hashIntentado, hashGuardado);
}
