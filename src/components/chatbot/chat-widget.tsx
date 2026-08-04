"use client";

import { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";

type Mensaje = { role: "user" | "assistant"; content: string };

const SALUDO: Mensaje = {
  role: "assistant",
  content: "¡Hola! 👋 Soy el asistente de CondoSync. Pregúntame cómo hacer algo en la app — crear un cobro, agregar coeficientes, avisar morosos, lo que sea.",
};

function formatearMensaje(text: string) {
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // Negrita
  html = html.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");

  // Cursiva
  html = html.replace(/\*(.*?)\*/g, "<em>$1</em>");

  // Viñetas al inicio de línea
  html = html.replace(/^\s*[\*\-]\s+/gm, "• ");

  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

export function ChatWidget() {
  const [abierto, setAbierto] = useState(false);
  const [burbujaVisible, setBurbujaVisible] = useState(false);
  const [mensajes, setMensajes] = useState<Mensaje[]>([SALUDO]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sessionStorage.getItem("condosync_chat_burbuja_vista")) return;
    const timer = setTimeout(() => setBurbujaVisible(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  function cerrarBurbuja() {
    setBurbujaVisible(false);
    sessionStorage.setItem("condosync_chat_burbuja_vista", "1");
  }

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensajes, abierto]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const contenido = texto.trim();
    if (!contenido || enviando) return;

    const historial = [...mensajes, { role: "user" as const, content: contenido }];
    setMensajes(historial);
    setTexto("");
    setError(null);
    setEnviando(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: historial.filter((m) => m !== SALUDO) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo responder. Intenta de nuevo.");
        return;
      }
      setMensajes((m) => [...m, { role: "assistant", content: data.reply }]);
    } catch {
      setError("No se pudo conectar con el chat. Revisa tu conexión.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-30 print:hidden sm:bottom-6 sm:right-6">
      {abierto && (
        <div className="mb-3 flex h-[28rem] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-gray-100 bg-blue-600 px-4 py-3">
            <p className="text-sm font-semibold text-white">Ayuda de CondoSync</p>
            <button
              onClick={() => setAbierto(false)}
              aria-label="Cerrar chat"
              className="text-white/80 transition hover:text-white"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {mensajes.map((m, i) => (
              <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm",
                    m.role === "user" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-800"
                  )}
                >
                  {formatearMensaje(m.content)}
                </div>
              </div>
            ))}
            {enviando && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-gray-100 px-3 py-2 text-sm text-gray-400">Escribiendo…</div>
              </div>
            )}
            {error && <p className="text-center text-xs text-red-600">{error}</p>}
            <div ref={finRef} />
          </div>

          <form onSubmit={enviar} className="flex items-center gap-2 border-t border-gray-100 p-3">
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Escribe tu pregunta…"
              maxLength={2000}
              disabled={enviando}
              className="flex-1 rounded-full border border-gray-200 px-3 py-2 text-sm outline-none focus:border-blue-400 disabled:bg-gray-50"
            />
            <button
              type="submit"
              disabled={enviando || !texto.trim()}
              className="shrink-0 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-40"
            >
              Enviar
            </button>
          </form>
        </div>
      )}

      {!abierto && burbujaVisible && (
        <div className="absolute bottom-[4.5rem] right-0 w-64 animate-[bubble-in_0.25s_ease-out] rounded-2xl rounded-br-sm border border-gray-200 bg-white px-4 py-3 shadow-xl">
          <button
            onClick={cerrarBurbuja}
            aria-label="Cerrar mensaje"
            className="absolute right-1.5 top-1.5 text-gray-300 transition hover:text-gray-500"
          >
            ✕
          </button>
          <p className="pr-3 text-sm text-gray-700">
            👋 <span className="font-semibold text-gray-900">¿Tienes dudas?</span> Pregúntame cómo hacer algo en CondoSync
          </p>
        </div>
      )}

      {!abierto && !burbujaVisible && (
        <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
          <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-blue-500" />
        </span>
      )}

      <button
        onClick={() => {
          setAbierto((v) => !v);
          cerrarBurbuja();
        }}
        aria-label={abierto ? "Cerrar ayuda" : "Abrir ayuda"}
        className={cn(
          "flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-2xl text-white shadow-lg transition hover:bg-blue-700 hover:shadow-xl",
          !abierto && "animate-[bounce_2.5s_ease-in-out_infinite]"
        )}
      >
        {abierto ? "✕" : "💬"}
      </button>
    </div>
  );
}
