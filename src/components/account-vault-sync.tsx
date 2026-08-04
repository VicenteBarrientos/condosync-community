"use client";

import { useEffect } from "react";
import { sincronizarCuentaActiva } from "@/lib/actions/cuentas";

/**
 * Tras entrar al dashboard, registra la sesión actual en la bóveda del dispositivo
 * y limpia el flag de "agregar otra cuenta" para que /api/auth/* vuelva a normal.
 */
export function AccountVaultSync() {
  useEffect(() => {
    void sincronizarCuentaActiva().then(() => {
      // Soft refresh para que el menú muestre la otra cuenta recién guardada.
      // No hard-reload: la sesión ya está en cookie.
      if (typeof window !== "undefined" && window.location.search.includes("from=add")) {
        window.history.replaceState({}, "", "/edificios");
      }
    });
  }, []);
  return null;
}
