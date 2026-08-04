import { generateText } from "ai";
import { getCurrentUser } from "@/lib/session";
import { chatbotConfigurado, CHATBOT_MODEL, CHATBOT_SYSTEM_PROMPT } from "@/lib/chatbot";

const MAX_MENSAJES = 12; // últimos N mensajes del historial (controla costo/latencia)
const MAX_LARGO_MENSAJE = 2000;

type MensajeEntrada = { role: "user" | "assistant"; content: string };

function validarMensajes(body: unknown): MensajeEntrada[] | null {
  if (typeof body !== "object" || body === null || !("messages" in body)) return null;
  const raw = (body as { messages: unknown }).messages;
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const mensajes: MensajeEntrada[] = [];
  for (const m of raw.slice(-MAX_MENSAJES)) {
    if (typeof m !== "object" || m === null) return null;
    const { role, content } = m as Record<string, unknown>;
    if (role !== "user" && role !== "assistant") return null;
    if (typeof content !== "string" || !content.trim()) return null;
    mensajes.push({ role, content: content.slice(0, MAX_LARGO_MENSAJE) });
  }
  return mensajes;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (user.esDemo) {
    return Response.json({ error: "El chat con IA no está disponible en la demo." }, { status: 403 });
  }

  if (!chatbotConfigurado()) {
    return Response.json({ error: "El chat de ayuda no está configurado todavía." }, { status: 503 });
  }

  const mensajes = validarMensajes(await request.json().catch(() => null));
  if (!mensajes) return Response.json({ error: "Mensaje inválido." }, { status: 400 });

  try {
    const respuesta = await generateText({
      model: CHATBOT_MODEL,
      system: CHATBOT_SYSTEM_PROMPT,
      messages: mensajes,
      maxOutputTokens: 500,
    });

    return Response.json({ reply: respuesta.text || "No pude generar una respuesta. Intenta de nuevo." });
  } catch (e) {
    console.error("Error del chatbot:", e);
    return Response.json({ error: "El chat de ayuda no está disponible en este momento." }, { status: 502 });
  }
}
