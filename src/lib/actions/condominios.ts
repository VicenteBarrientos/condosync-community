"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { type FormState, str } from "./types";
import { eliminarBlobsHuerfanos } from "@/lib/blob-lifecycle";

/** Crea un condominio. Al terminar redirige a su página de detalle. */
export async function crearCondominio(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();

  const nombre = str(formData, "nombre");
  const direccion = str(formData, "direccion");
  const comuna = str(formData, "comuna");
  const region = str(formData, "region") || "Los Lagos";

  if (!nombre || !direccion || !comuna) {
    return { error: "Completa el nombre, la dirección y la comuna." };
  }

  const condominio = await prisma.condominio.create({
    data: { nombre, direccion, comuna, region, userId: user.id },
  });

  revalidatePath("/edificios");
  redirect(`/edificios/${condominio.id}`);
}

/** Actualiza datos generales y bancarios de un condominio (con chequeo de propiedad). */
export async function actualizarCondominio(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();

  const id = str(formData, "id");
  const nombre = str(formData, "nombre");
  const direccion = str(formData, "direccion");
  const comuna = str(formData, "comuna");
  const region = str(formData, "region") || "Los Lagos";

  if (!id) return { error: "Falta el identificador del edificio." };
  if (!nombre || !direccion || !comuna) {
    return { error: "Completa el nombre, la dirección y la comuna." };
  }

  // updateMany con userId en el where garantiza que solo el dueño puede modificar (anti-IDOR).
  const res = await prisma.condominio.updateMany({
    where: { id, userId: user.id },
    data: {
      nombre,
      direccion,
      comuna,
      region,
      banco: str(formData, "banco") || null,
      tipoCuenta: str(formData, "tipoCuenta") || null,
      numeroCuenta: str(formData, "numeroCuenta") || null,
      nombreTitular: str(formData, "nombreTitular") || null,
      rutTitular: str(formData, "rutTitular") || null,
    },
  });

  if (res.count === 0) return { error: "No encontramos el edificio o no tienes permiso." };

  revalidatePath(`/edificios/${id}`);
  redirect(`/edificios/${id}`);
}

/** Elimina un condominio y todo su contenido (con chequeo de propiedad). */
export async function eliminarCondominio(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = str(formData, "id");
  if (!id) return;

  // Verificar propiedad antes de borrar.
  const propio = await prisma.condominio.findFirst({ where: { id, userId: user.id }, select: { id: true } });
  if (!propio) return;

  const comprobantes = await prisma.comprobante.findMany({
    where: { partida: { gastoComun: { condominioId: id } } },
    select: { url: true },
  });

  // Borrar cobros primero: Cobro.unidad es onDelete RESTRICT y bloquearía la cascada.
  await prisma.$transaction([
    prisma.cobro.deleteMany({ where: { unidad: { condominioId: id } } }),
    prisma.condominio.delete({ where: { id } }),
  ]);
  await eliminarBlobsHuerfanos(comprobantes.map((item) => item.url));

  revalidatePath("/edificios");
  redirect("/edificios");
}
