"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { deleteStoredBlob, putPrivate } from "@/lib/blob";
import { detectarTipoDeFile, nombreArchivoSeguro } from "@/lib/archivo-magic";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { type FormState } from "./types";

const MAX_TAMANO = 10 * 1024 * 1024; // 10 MB

/** Sube una boleta/factura (PDF o foto) y la asocia a una partida concreta del gasto comun. */
export async function subirComprobante(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (user.esDemo) {
    return { error: "En modo demo no se suben archivos." };
  }
  const partidaId = String(formData.get("partidaId") ?? "");
  if (!partidaId) return { error: "Falta la partida del gasto." };

  const partida = await prisma.partida.findFirst({
    where: { id: partidaId, gastoComun: { condominio: { userId: user.id } } },
    select: {
      id: true,
      gastoComunId: true,
      gastoComun: { select: { condominioId: true, condominio: { select: { esDemo: true } } } },
    },
  });
  if (!partida) return { error: "No encontramos la partida o no tienes permiso." };
  if (partida.gastoComun.condominio.esDemo) return { error: "En modo demo no se suben archivos." };

  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Selecciona un archivo." };
  if (archivo.size > MAX_TAMANO) return { error: "El archivo es demasiado grande (max. 10 MB)." };
  const tipo = await detectarTipoDeFile(archivo);
  if (!tipo) {
    return { error: "Formato no soportado. Usa PDF, PNG, JPG o WebP." };
  }

  let storedRef: string | null = null;
  try {
    const blob = await putPrivate(
      `boletas/${partida.gastoComun.condominioId}/${partida.gastoComunId}/${partidaId}/${randomUUID()}.${tipo.extension}`,
      archivo,
      {
        contentType: tipo.mime,
      }
    );
    storedRef = blob.ref;
    await prisma.comprobante.create({
      data: { partidaId, nombreArchivo: nombreArchivoSeguro(archivo.name), url: blob.ref, tamano: archivo.size },
    });
  } catch (e) {
    if (storedRef) await deleteStoredBlob(storedRef).catch(() => undefined);
    console.error("No se pudo guardar el comprobante.", e instanceof Error ? e.name : "Error");
    return { error: "No pudimos subir el archivo. Intenta de nuevo." };
  }

  revalidatePath(`/edificios/${partida.gastoComun.condominioId}/cobro/${partida.gastoComunId}`);
  return { ok: true };
}

/** Elimina una boleta (del storage y de la base). */
export async function eliminarComprobante(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (user.esDemo) return;
  const comprobanteId = String(formData.get("comprobanteId") ?? "");
  if (!comprobanteId) return;

  const comprobante = await prisma.comprobante.findFirst({
    where: { id: comprobanteId, partida: { gastoComun: { condominio: { userId: user.id } } } },
    select: {
      id: true,
      url: true,
      partida: { select: { gastoComunId: true, gastoComun: { select: { condominioId: true } } } },
    },
  });
  if (!comprobante) return;

  await prisma.comprobante.delete({ where: { id: comprobante.id } });
  try {
    await deleteStoredBlob(comprobante.url);
  } catch (e) {
    // La fila ya no expone el documento; un blob huérfano es recuperable mediante el GC.
    console.error("Error eliminando boleta huérfana del storage:", e instanceof Error ? e.name : "Error");
  }

  revalidatePath(`/edificios/${comprobante.partida.gastoComun.condominioId}/cobro/${comprobante.partida.gastoComunId}`);
}
