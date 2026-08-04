/**
 * Abre un chat de WhatsApp: usa la app de escritorio si está disponible, y si
 * no, cae en la pestaña web reutilizada — sin diálogos ni pantallas de por
 * medio en ningún caso.
 *
 * Intento #1 (PR #40) disparaba `whatsapp://send` Y abría el popup wa.me en
 * el mismo clic. Eso rompe: el navegador solo permite una navegación
 * "gatillada por el usuario" por gesto, así que la segunda (el popup) queda
 * bloqueada y termina redirigiendo la pestaña PRINCIPAL de CondoSync al
 * fallback web. Revertido en PR #41.
 *
 * Este intento evita competir por el mismo gesto: dispara SOLO el link nativo
 * `whatsapp://send` en la pestaña actual y escucha si la ventana pierde el
 * foco (señal de que el SO saltó a la app). Si no pasa nada en ~700ms —sin
 * app instalada, o sin `whatsapp:` configurado como protocolo default—, recién
 * ahí abre/reutiliza el popup nombrado con el link web de siempre. El
 * `window.open` del fallback sigue ocurriendo dentro de la ventana de
 * "activación" del clic (~unos segundos en Chrome), así que no lo bloquea
 * como popup pese al setTimeout.
 *
 * Solo para client components (usa `window`/`document`).
 */
const WA_WINDOW_NAME = "condosync_whatsapp";
const WA_FALLBACK_MS = 700;

function linkAppWhatsApp(url: string): string | null {
  try {
    const u = new URL(url);
    const texto = u.searchParams.get("text") ?? "";
    const telefono = u.searchParams.get("phone") ?? u.pathname.replace(/^\/+/, "");
    if (!/^\d+$/.test(telefono)) return null;
    return `whatsapp://send?phone=${telefono}&text=${encodeURIComponent(texto)}`;
  } catch {
    return null;
  }
}

function abrirWhatsAppWeb(url: string): void {
  // No usar "noopener" en features: en varios navegadores rompe el reuso del
  // target nombrado y vuelve a abrir ventanas nuevas.
  const win = window.open(url, WA_WINDOW_NAME);
  if (win) {
    try {
      win.focus();
    } catch {
      // Cross-origin: focus puede fallar; la navegación igual ocurrió.
    }
    return;
  }

  // Popup bloqueado: última opción, misma pestaña (el admin vuelve con atrás).
  window.location.assign(url);
}

export function abrirWhatsApp(url: string): void {
  if (typeof window === "undefined" || !url) return;

  const linkApp = linkAppWhatsApp(url);
  if (!linkApp) {
    abrirWhatsAppWeb(url);
    return;
  }

  let tomoElControl = false;
  const marcar = () => {
    tomoElControl = true;
  };
  window.addEventListener("blur", marcar, { once: true });
  document.addEventListener("visibilitychange", marcar, { once: true });

  window.location.href = linkApp;

  window.setTimeout(() => {
    window.removeEventListener("blur", marcar);
    document.removeEventListener("visibilitychange", marcar);
    if (!tomoElControl) abrirWhatsAppWeb(url);
  }, WA_FALLBACK_MS);
}
