import { Resend } from "resend";

/** True si Resend está configurado (hay API key). */
export function emailConfigurado(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

type AdjuntoEmail = {
  filename: string;
  content: Buffer;
};

type EnviarEmailArgs = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: AdjuntoEmail[];
};

/**
 * Envía un email vía Resend. Nunca lanza: devuelve { ok, error } para que la Server Action
 * pueda registrar el resultado como Aviso ENVIADO/FALLIDO.
 */
export async function enviarEmail({ to, subject, text, html, attachments }: EnviarEmailArgs): Promise<{ ok: boolean; error?: string }> {
  if (!process.env.RESEND_API_KEY) {
    return { ok: false, error: "Email no configurado: falta RESEND_API_KEY en el entorno." };
  }
  const from = process.env.EMAIL_FROM ?? "CondoSync <onboarding@resend.dev>";
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from,
      to,
      subject,
      text,
      html,
      attachments: attachments?.map((a) => ({
        filename: a.filename,
        content: a.content,
      })),
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error desconocido al enviar email" };
  }
}
