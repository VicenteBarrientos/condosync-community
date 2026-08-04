"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { deleteStoredBlob, putPrivate } from "@/lib/blob";
import { detectarTipoDeFile } from "@/lib/archivo-magic";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { type FormState } from "./types";

const MAX_TAMANO = 2 * 1024 * 1024; // 2 MB

function revalidarCuenta() {
  revalidatePath("/edificios/cuenta");
  revalidatePath("/edificios");
}

/** Sube o reemplaza la firma del administrador. */
export async function subirFirmaAdmin(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (user.esDemo) {
    return { error: "En modo demo no se guarda la firma. Entrá con tu cuenta real." };
  }

  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) {
    return { error: "Selecciona una imagen de firma (PNG o JPG)." };
  }
  if (archivo.size > MAX_TAMANO) return { error: "La imagen es demasiado grande (máx. 2 MB)." };
  const tipo = await detectarTipoDeFile(archivo);
  if (!tipo || (tipo.mime !== "image/png" && tipo.mime !== "image/jpeg")) {
    return { error: "Formato no soportado. Usa PNG o JPG (fondo transparente ideal)." };
  }

  const actual = await prisma.user.findUnique({
    where: { id: user.id },
    select: { firmaUrl: true },
  });

  let storedRef: string | null = null;
  try {
    const stored = await putPrivate(`firmas/${user.id}/${randomUUID()}.${tipo.extension}`, archivo, {
      contentType: tipo.mime,
    });
    storedRef = stored.ref;
    await prisma.user.update({
      where: { id: user.id },
      data: { firmaUrl: stored.ref },
    });
    if (actual?.firmaUrl && actual.firmaUrl !== stored.ref) {
      try {
        await deleteStoredBlob(actual.firmaUrl);
      } catch {
        // best-effort
      }
    }
  } catch (e) {
    if (storedRef) await deleteStoredBlob(storedRef).catch(() => undefined);
    console.error("No se pudo guardar la firma.", e instanceof Error ? e.name : "Error");
    return { error: "No pudimos subir la firma. Intenta de nuevo." };
  }

  revalidarCuenta();
  return { ok: true };
}

/** Quita la firma subida (vuelve a la demo en colillas si auto está activo). */
export async function eliminarFirmaAdmin(): Promise<FormState> {
  const user = await requireUser();
  if (user.esDemo) return { error: "En modo demo no se edita la firma." };

  const actual = await prisma.user.findUnique({
    where: { id: user.id },
    select: { firmaUrl: true },
  });
  if (!actual?.firmaUrl) return { ok: true };

  await prisma.user.update({ where: { id: user.id }, data: { firmaUrl: null } });
  try {
    await deleteStoredBlob(actual.firmaUrl);
  } catch (e) {
    console.error("Error eliminando firma huérfana del storage:", e instanceof Error ? e.name : "Error");
  }
  revalidarCuenta();
  return { ok: true };
}

/** Activa/desactiva la inserción automática de firma en colillas. */
export async function setFirmaAutoColilla(formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (user.esDemo) return { error: "En modo demo no se guardan preferencias de firma." };

  const raw = String(formData.get("firmaAutoColilla") ?? "");
  const on = raw === "1" || raw === "true" || raw === "on";
  await prisma.user.update({
    where: { id: user.id },
    data: { firmaAutoColilla: on },
  });
  revalidarCuenta();
  return { ok: true };
}
