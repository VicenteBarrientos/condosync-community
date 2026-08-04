import { readFile } from "fs/promises";
import path from "path";
import { readStoredBlob } from "./blob";
import { detectarTipoArchivo } from "./archivo-magic";
import { prisma } from "./prisma";

export type FirmaAdminPrefs = {
  firmaUrl: string | null;
  firmaAutoColilla: boolean;
};

let cacheDemo: Uint8Array | null | undefined;

/** PNG de firma demo (public/firma-demo.png) para colillas sin firma subida. */
export async function bytesFirmaDemoPng(): Promise<Uint8Array | null> {
  if (cacheDemo !== undefined) return cacheDemo;
  try {
    cacheDemo = new Uint8Array(await readFile(path.join(process.cwd(), "public", "firma-demo.png")));
  } catch {
    cacheDemo = null;
  }
  return cacheDemo;
}

export async function prefsFirmaAdmin(userId: string): Promise<FirmaAdminPrefs> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { firmaUrl: true, firmaAutoColilla: true },
  });
  return {
    firmaUrl: u?.firmaUrl ?? null,
    firmaAutoColilla: u?.firmaAutoColilla ?? true,
  };
}

/**
 * Resuelve qué imagen de firma mostrar en colillas.
 * - auto off → null (solo línea de firma)
 * - auto on + firma del usuario → esa URL
 * - auto on + sin firma → /firma-demo.png
 */
export function urlFirmaParaColilla(prefs: FirmaAdminPrefs, userId: string): string | null {
  if (!prefs.firmaAutoColilla) return null;
  return prefs.firmaUrl ? `/api/firmas/${userId}` : "/firma-demo.png";
}

export async function bytesFirmaAdmin(userId: string): Promise<{ bytes: Uint8Array; kind: "png" | "jpg" } | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { firmaUrl: true } });
  if (!user?.firmaUrl) return null;
  const stored = await readStoredBlob(user.firmaUrl);
  if (!stored) return null;
  const bytes = new Uint8Array(await new Response(stored.stream).arrayBuffer());
  return tipoFirmaPdf(bytes);
}

/** Carga una firma sin exponer la referencia privada del storage. */
export async function bytesDesdeUrlFirma(url: string): Promise<{ bytes: Uint8Array; kind: "png" | "jpg" } | null> {
  try {
    if (url === "/firma-demo.png") {
      const bytes = await bytesFirmaDemoPng();
      return bytes ? { bytes, kind: "png" } : null;
    }

    const match = url.match(/^\/api\/firmas\/([^/?#]+)$/);
    if (match) return bytesFirmaAdmin(decodeURIComponent(match[1]));

    // Compatibilidad temporal para referencias guardadas antes de las rutas privadas.
    const stored = await readStoredBlob(url);
    if (!stored) return null;
    const bytes = new Uint8Array(await new Response(stored.stream).arrayBuffer());
    return tipoFirmaPdf(bytes);
  } catch {
    return null;
  }
}

function tipoFirmaPdf(bytes: Uint8Array): { bytes: Uint8Array; kind: "png" | "jpg" } | null {
  const tipo = detectarTipoArchivo(bytes);
  if (tipo?.mime === "image/jpeg") return { bytes, kind: "jpg" };
  if (tipo?.mime === "image/png") return { bytes, kind: "png" };
  // pdf-lib no incrusta WebP. La ruta web sí conserva la visualización de firmas legacy;
  // el runbook indica re-subirlas como PNG/JPEG antes de depender de ellas en colillas PDF.
  return null;
}
