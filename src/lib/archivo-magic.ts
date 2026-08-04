export type TipoArchivoSeguro = {
  mime: "application/pdf" | "image/png" | "image/jpeg" | "image/webp";
  extension: "pdf" | "png" | "jpg" | "webp";
};

export function detectarTipoArchivo(bytes: Uint8Array): TipoArchivoSeguro | null {
  if (bytes.length >= 5 && new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-") {
    return { mime: "application/pdf", extension: "pdf" };
  }
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value)
  ) {
    return { mime: "image/png", extension: "png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", extension: "jpg" };
  }
  if (
    bytes.length >= 12 &&
    new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
    new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP"
  ) {
    return { mime: "image/webp", extension: "webp" };
  }
  return null;
}

export async function detectarTipoDeFile(file: File): Promise<TipoArchivoSeguro | null> {
  return detectarTipoArchivo(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
}

/** Reconoce contenedores Excel modernos (ZIP) y libros binarios OLE antiguos. */
export function esArchivoExcel(bytes: Uint8Array): boolean {
  const zip =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07) &&
    (bytes[3] === 0x04 || bytes[3] === 0x06 || bytes[3] === 0x08);
  const ole =
    bytes.length >= 8 &&
    [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((value, index) => bytes[index] === value);
  return zip || ole;
}

export function nombreArchivoSeguro(nombre: string): string {
  const limpio = nombre
    .normalize("NFKC")
    .replace(/[\\/\r\n\0-\x1f\x7f]/g, "_")
    .trim()
    .slice(0, 120);
  return limpio || "archivo";
}
