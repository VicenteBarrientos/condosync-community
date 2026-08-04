import { readFile } from "fs/promises";
import path from "path";

let cache: Uint8Array | null | undefined;

/** PNG del ícono CondoSync (public/logo-colilla.png) para incrustar en PDF. */
export async function bytesLogoColillaPng(): Promise<Uint8Array | null> {
  if (cache !== undefined) return cache;
  try {
    cache = new Uint8Array(await readFile(path.join(process.cwd(), "public", "logo-colilla.png")));
  } catch {
    cache = null;
  }
  return cache;
}