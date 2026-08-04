import { telefonoParaWhatsApp } from "./utils";

export type DatosComunicado = {
  residenteNombre: string;
  condominioNombre: string;
  titulo: string;
  mensaje: string;
};

/** Mensaje del comunicado, en español de Chile, igual de amigable que los avisos de cobro. */
export function construirMensajeComunicado(d: DatosComunicado): string {
  return [
    `Hola ${d.residenteNombre} 👋`,
    "",
    `📢 ${d.titulo}`,
    "",
    d.mensaje,
    "",
    `— ${d.condominioNombre}`,
    "",
    `Revisa todos los avisos en: ${(process.env.NEXTAUTH_URL ?? "http://localhost:3001").replace(/\/$/, "")}/portal/login`,
  ].join("\n");
}

export function asuntoComunicado(d: DatosComunicado): string {
  return `${d.condominioNombre} — ${d.titulo}`;
}

/** Link wa.me con el mensaje pre-armado. null si el residente no tiene teléfono utilizable. */
export function linkWhatsAppComunicado(telefono: string | null | undefined, mensaje: string): string | null {
  const numero = telefonoParaWhatsApp(telefono);
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}
