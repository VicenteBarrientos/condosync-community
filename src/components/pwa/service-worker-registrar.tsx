"use client";

import { useEffect } from "react";

const CACHE_PREFIX = "condosync-pwa";

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    void cleanupLocalServiceWorker();
  }, []);

  return null;
}

async function cleanupLocalServiceWorker() {
  const registrations = await navigator.serviceWorker.getRegistrations();
  if (registrations.length > 0) {
    await Promise.all(registrations.map((registration) => registration.unregister()));

    if ("caches" in window) {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((cacheName) => cacheName.startsWith(CACHE_PREFIX))
          .map((cacheName) => caches.delete(cacheName)),
      );
    }
    // Sin reload forzado: compite con la navegación que ya está en curso
    // (login/switch-account) y el navegador la aborta a medio camino
    // (ERR_ABORTED), mostrando su pantalla nativa de error por un instante.
    // sw.js actual no tiene fetch handler, así que no sirve de nada apurar
    // la liberación de control — la próxima navegación ya no estará
    // controlada por el SW una vez que el unregister se aplique.
  }
}
