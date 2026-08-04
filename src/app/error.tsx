"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { BrandBackground } from "@/components/brand-background";

const MAX_AUTO_RETRIES = 3;
const RETRY_STORAGE_PREFIX = "cs-err-retry:";
const RETRY_WINDOW_MS = 45_000;

/**
 * Boundary de error de la app.
 * Reintenta en silencio varias veces (cold start DB / race post-login) y solo
 * muestra "No pudimos cargar…" si fallan todos los reintentos.
 */
export default function Error({
  error,
  reset,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  reset?: () => void;
  unstable_retry?: () => void;
}) {
  const retry = unstable_retry ?? reset;
  // No usar `typeof window` acá: en SSR siempre es undefined, así que ese check
  // hacía que el HTML del servidor renderizara el mensaje de error rojo y recién
  // al hidratar en el cliente cambiara al spinner silencioso — eso era el flash
  // de "no pudimos cargar" que se veía al loguearse o cambiar de cuenta.
  const [showError, setShowError] = useState(() => !retry);

  useEffect(() => {
    console.error(error);
  }, [error]);

  useEffect(() => {
    if (!retry || typeof window === "undefined") {
      return;
    }

    const path = window.location.pathname;
    const key = `${RETRY_STORAGE_PREFIX}${path}`;
    let count = 0;
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as { count?: number; at?: number };
        const at = typeof parsed.at === "number" ? parsed.at : 0;
        if (Date.now() - at < RETRY_WINDOW_MS) {
          count = typeof parsed.count === "number" ? parsed.count : 0;
        }
      }
    } catch {
      count = 0;
    }

    if (count >= MAX_AUTO_RETRIES) {
      setTimeout(() => setShowError(true), 0);
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* ignore */
      }
      return;
    }

    const next = count + 1;
    try {
      sessionStorage.setItem(key, JSON.stringify({ count: next, at: Date.now() }));
    } catch {
      /* ignore */
    }

    // Backoff: ~350ms, 700ms, 1400ms
    const delay = 350 * Math.pow(2, count);
    const t = window.setTimeout(() => {
      retry();
    }, delay);
    return () => window.clearTimeout(t);
  }, [error, retry]);

  if (!showError) {
    return (
      <BrandBackground>
        <div className="flex min-h-screen items-center justify-center px-4">
          <div className="w-full max-w-md text-center">
            <div className="mx-auto mb-4 h-10 w-10 animate-pulse rounded-xl bg-blue-100" />
            <p className="text-sm text-gray-500">Cargando tu cuenta…</p>
          </div>
        </div>
      </BrandBackground>
    );
  }

  return (
    <BrandBackground>
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md text-center">
          <div
            aria-hidden="true"
            className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-2xl"
          >
            ⚠️
          </div>
          <h1 className="text-xl font-bold text-gray-900">Algo salió mal</h1>
          <p className="mt-2 text-sm text-gray-500">
            No pudimos cargar esta página. Puede ser un problema temporal de conexión.
            Vuelve a intentarlo en unos segundos.
          </p>
          {retry && (
            <Button
              onClick={() => {
                try {
                  sessionStorage.removeItem(`${RETRY_STORAGE_PREFIX}${window.location.pathname}`);
                } catch {
                  /* ignore */
                }
                setShowError(false);
                retry();
              }}
              className="mt-6"
            >
              Reintentar
            </Button>
          )}
        </div>
      </div>
    </BrandBackground>
  );
}
