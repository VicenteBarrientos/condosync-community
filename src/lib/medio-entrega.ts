import type { MedioEntrega } from "@prisma/client";

export const MEDIOS_ENTREGA: { valor: MedioEntrega; label: string }[] = [
  { valor: "IMPRESO", label: "Impreso (conserje)" },
  { valor: "EMAIL", label: "Email" },
  { valor: "WHATSAPP", label: "WhatsApp" },
];

const labels = new Map(MEDIOS_ENTREGA.map((m) => [m.valor, m.label]));

export function medioEntregaLabel(medio: MedioEntrega): string {
  return labels.get(medio) ?? medio;
}

/** Inferencia al crear/editar residente si el admin no eligió medio explícito. */
export function inferirMedioEntrega(
  email: string | null | undefined,
  telefono: string | null | undefined,
  explicito?: MedioEntrega | null
): MedioEntrega {
  if (explicito) return explicito;
  if (email?.trim()) return "EMAIL";
  if (telefono?.trim()) return "WHATSAPP";
  return "IMPRESO";
}

export function esMedioEntrega(v: string): v is MedioEntrega {
  return v === "IMPRESO" || v === "EMAIL" || v === "WHATSAPP";
}

export function puedeEnviarPorMedio(
  medio: MedioEntrega,
  residente: { email: string | null; telefono: string | null }
): boolean {
  if (medio === "EMAIL") return Boolean(residente.email?.trim());
  if (medio === "WHATSAPP") return Boolean(residente.telefono?.trim());
  return true;
}