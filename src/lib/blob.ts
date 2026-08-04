import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del as vercelDel, get as vercelGet, list as vercelList, put as vercelPut } from "@vercel/blob";

const LOCAL_ROOT = path.resolve(process.cwd(), ".data", "blobs");

type PutPrivateOptions = {
  contentType: string;
  addRandomSuffix?: boolean;
  allowOverwrite?: boolean;
};

export type StoredBlobRead = {
  stream: ReadableStream<Uint8Array>;
  contentType: string;
  size: number;
};

function driver(): "local" | "vercel" {
  const configured = process.env.CONDOSYNC_STORAGE_DRIVER;
  if (configured === "local" || configured === "vercel") return configured;
  return process.env.VERCEL === "1" ? "vercel" : "local";
}

export function validarBlobPathname(value: string): string {
  const pathname = value.replace(/\\/g, "/").replace(/^\/+/, "");
  const segmentos = pathname.split("/");
  if (
    !pathname ||
    segmentos.some(
      (segmento) => !segmento || segmento === "." || segmento === ".." || !/^[a-zA-Z0-9._-]+$/.test(segmento)
    )
  ) {
    throw new Error("Ruta de almacenamiento inválida.");
  }
  return pathname;
}

function localPath(pathname: string, root = LOCAL_ROOT): string {
  const normalized = validarBlobPathname(pathname);
  const resolved = path.resolve(root, ...normalized.split("/"));
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error("Ruta de almacenamiento fuera del directorio permitido.");
  }
  return resolved;
}

function agregarSufijo(pathname: string): string {
  const ext = path.posix.extname(pathname);
  const base = ext ? pathname.slice(0, -ext.length) : pathname;
  return `${base}-${randomUUID()}${ext}`;
}

function refLocal(pathname: string): string {
  return `local-blob:${Buffer.from(pathname).toString("base64url")}`;
}

function refVercel(pathname: string): string {
  return `vercel-blob:${Buffer.from(pathname).toString("base64url")}`;
}

function decodeRef(ref: string, prefix: string): string {
  return validarBlobPathname(Buffer.from(ref.slice(prefix.length), "base64url").toString("utf8"));
}

function inferirContentType(pathname: string): string {
  const ext = path.extname(pathname).toLowerCase();
  if (ext === ".pdf") return "application/pdf";
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "application/octet-stream";
}

export async function putPrivate(
  pathnameInput: string,
  body: Blob,
  options: PutPrivateOptions
): Promise<{ ref: string; size: number; pathname: string }> {
  let pathname = validarBlobPathname(pathnameInput);
  if (options.addRandomSuffix) pathname = agregarSufijo(pathname);

  if (driver() === "vercel") {
    const stored = await vercelPut(pathname, body, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: options.allowOverwrite,
      contentType: options.contentType,
    });
    return { ref: refVercel(stored.pathname), size: body.size, pathname: stored.pathname };
  }

  const destination = localPath(pathname);
  await mkdir(path.dirname(destination), { recursive: true });
  if (!options.allowOverwrite) {
    await writeFile(destination, Buffer.from(await body.arrayBuffer()), { flag: "wx" });
  } else {
    await writeFile(destination, Buffer.from(await body.arrayBuffer()));
  }
  return { ref: refLocal(pathname), size: body.size, pathname };
}

async function readLocal(pathname: string, root = LOCAL_ROOT): Promise<StoredBlobRead | null> {
  try {
    const bytes = await readFile(localPath(pathname, root));
    const contentType = inferirContentType(pathname);
    return {
      stream: new Blob([new Uint8Array(bytes)], { type: contentType }).stream(),
      contentType,
      size: bytes.length,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function readPrivatePathname(pathname: string): Promise<StoredBlobRead | null> {
  const normalized = validarBlobPathname(pathname);
  if (driver() === "local") return readLocal(normalized);
  const result = await vercelGet(normalized, { access: "private" });
  if (!result || result.statusCode !== 200) return null;
  return {
    stream: result.stream,
    contentType: result.blob.contentType,
    size: result.blob.size,
  };
}

/** Lee refs opacas nuevas y, temporalmente, URLs públicas/locales del sistema anterior. */
export async function readStoredBlob(ref: string): Promise<StoredBlobRead | null> {
  if (ref.startsWith("local-blob:")) return readLocal(decodeRef(ref, "local-blob:"));
  if (ref.startsWith("vercel-blob:")) {
    const result = await vercelGet(decodeRef(ref, "vercel-blob:"), { access: "private" });
    if (!result || result.statusCode !== 200) return null;
    return { stream: result.stream, contentType: result.blob.contentType, size: result.blob.size };
  }

  if (ref.startsWith("/uploads/")) {
    return readLocal(ref.slice("/uploads/".length), path.resolve(process.cwd(), "public", "uploads"));
  }

  if (/^https:\/\/[^/]+\.blob\.vercel-storage\.com\//i.test(ref)) {
    const access = ref.includes(".public.blob.vercel-storage.com/") ? "public" : "private";
    const result = await vercelGet(ref, { access });
    if (!result || result.statusCode !== 200) return null;
    return { stream: result.stream, contentType: result.blob.contentType, size: result.blob.size };
  }

  return null;
}

export async function deleteStoredBlob(ref: string): Promise<void> {
  if (ref.startsWith("local-blob:")) {
    await unlink(localPath(decodeRef(ref, "local-blob:"))).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
    return;
  }
  if (ref.startsWith("vercel-blob:")) {
    await vercelDel(decodeRef(ref, "vercel-blob:"));
    return;
  }
  if (ref.startsWith("/uploads/")) {
    await unlink(localPath(ref.slice("/uploads/".length), path.resolve(process.cwd(), "public", "uploads"))).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      }
    );
    return;
  }
  if (/^https:\/\/[^/]+\.blob\.vercel-storage\.com\//i.test(ref)) {
    await vercelDel(ref);
  }
}

export async function deletePrivatePathname(pathnameInput: string): Promise<void> {
  const pathname = validarBlobPathname(pathnameInput);
  if (driver() === "vercel") {
    await vercelDel(pathname);
    return;
  }
  await unlink(localPath(pathname)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}

async function listarLocalRecursivo(root: string, actual: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(actual, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const resultados: string[] = [];
  for (const entry of entries) {
    const absolute = path.join(actual, entry.name);
    if (entry.isDirectory()) resultados.push(...(await listarLocalRecursivo(root, absolute)));
    else if (entry.isFile()) resultados.push(path.relative(root, absolute).split(path.sep).join("/"));
  }
  return resultados;
}

/** Lista pathnames privados bajo un prefijo validado; se usa solo para retención/GC. */
export async function listPrivatePathnames(prefixInput: string): Promise<string[]> {
  const prefix = `${validarBlobPathname(prefixInput.replace(/\/$/, ""))}/`;
  if (driver() === "local") {
    return listarLocalRecursivo(LOCAL_ROOT, localPath(prefix.slice(0, -1)));
  }

  const pathnames: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await vercelList({ prefix, cursor, limit: 1000 });
    pathnames.push(...page.blobs.map((blob) => blob.pathname));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return pathnames;
}
