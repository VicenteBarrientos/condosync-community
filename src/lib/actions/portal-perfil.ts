"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireResidente } from "@/lib/residente-session";
import { type FormState, str } from "./types";

/** El residente edita su propio nombre/teléfono. El email no se cambia aquí (requeriría
 *  re-verificación); si necesita cambiarlo, que lo pida a su administrador. */
export async function actualizarPerfilResidente(_prev: FormState, formData: FormData): Promise<FormState> {
  const residente = await requireResidente();
  const nombre = str(formData, "nombre");
  const telefono = str(formData, "telefono") || null;

  if (!nombre) return { error: "El nombre no puede quedar vacío." };
  if (nombre.length > 100) return { error: "El nombre es demasiado largo." };

  await prisma.residente.update({
    where: { id: residente.id },
    data: { nombre, telefono },
  });

  revalidatePath("/portal");
  revalidatePath("/portal/perfil");
  return { ok: true };
}
