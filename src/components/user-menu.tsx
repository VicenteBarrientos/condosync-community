"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  agregarOtraCuenta,
  cerrarSesionActual,
  cerrarTodasLasCuentas,
} from "@/lib/actions/cuentas";
import { cambiarAMiPerfil, entrarModoDemo, salirModoDemo } from "@/lib/actions/demo";
import type { VaultAccountPublic } from "@/lib/account-vault";

export function UserMenu({
  nombre,
  email,
  image,
  esDemo = false,
  otrasCuentas = [],
}: {
  nombre?: string | null;
  email?: string | null;
  image?: string | null;
  esDemo?: boolean;
  otrasCuentas?: VaultAccountPublic[];
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const iniciales = (nombre ?? email ?? "?").trim().charAt(0).toUpperCase();

  function switchTo(userId: string) {
    setError(null);
    // Hard navigation intencional: el endpoint cambia la cookie de sesión antes del redirect.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/api/auth/switch-account?userId=${userId}`);
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition hover:bg-gray-100"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {image ? (
          <Image
            src={image}
            alt=""
            width={28}
            height={28}
            className="h-7 w-7 rounded-full object-cover"
            unoptimized
          />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
            {iniciales}
          </span>
        )}
        <span className="hidden max-w-[10rem] truncate text-gray-700 sm:block">{nombre ?? email}</span>
        <span aria-hidden="true" className="text-gray-400">
          ▾
        </span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-10 mt-1 w-72 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg"
        >
          <div className="border-b border-gray-100 px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
              Cuenta activa
            </p>
            {nombre && <p className="mt-0.5 truncate text-sm font-medium text-gray-900">{nombre}</p>}
            {email && <p className="truncate text-xs text-gray-500">{email}</p>}
            {esDemo && (
              <p className="mt-1 text-xs font-medium text-amber-700">Modo demo</p>
            )}
          </div>

          {!esDemo && otrasCuentas.length > 0 && (
            <div className="border-b border-gray-100 py-1">
              <p className="px-4 py-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">
                Cambiar de cuenta
              </p>
              {otrasCuentas.map((a) => {
                const ini = (a.name ?? a.email).trim().charAt(0).toUpperCase();
                return (
                  <button
                    key={a.userId}
                    role="menuitem"
                    type="button"
                    onClick={() => switchTo(a.userId)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-gray-700 transition hover:bg-gray-50 disabled:opacity-60"
                  >
                    {a.image ? (
                      <Image
                        src={a.image}
                        alt=""
                        width={28}
                        height={28}
                        className="h-7 w-7 shrink-0 rounded-full object-cover"
                        unoptimized
                      />
                    ) : (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-600">
                        {ini}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-gray-900">
                        {a.name ?? a.email}
                      </span>
                      {a.name && (
                        <span className="block truncate text-xs text-gray-500">{a.email}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {error && (
            <p className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">
              {error}
            </p>
          )}

          <Link
            href="/edificios/cuenta"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block w-full px-4 py-2.5 text-left text-sm text-gray-700 transition hover:bg-gray-50"
          >
            Mi cuenta · Firma
          </Link>

          {!esDemo && (
            <form action={agregarOtraCuenta}>
              <button
                role="menuitem"
                type="submit"
                className="block w-full px-4 py-2.5 text-left text-sm text-gray-700 transition hover:bg-gray-50"
              >
                + Agregar otra cuenta
              </button>
            </form>
          )}

          {esDemo ? (
            <>
              <form action={cambiarAMiPerfil}>
                <button
                  role="menuitem"
                  type="submit"
                  className="block w-full px-4 py-2.5 text-left text-sm text-gray-700 transition hover:bg-gray-50"
                >
                  Cambiar a mi perfil
                </button>
              </form>
              <form action={salirModoDemo}>
                <button
                  role="menuitem"
                  type="submit"
                  className="block w-full border-t border-gray-100 px-4 py-2.5 text-left text-sm text-gray-700 transition hover:bg-gray-50"
                >
                  Cerrar sesión
                </button>
              </form>
            </>
          ) : (
            <>
              <form action={entrarModoDemo}>
                <button
                  role="menuitem"
                  type="submit"
                  className="block w-full px-4 py-2.5 text-left text-sm text-gray-700 transition hover:bg-gray-50"
                >
                  Cambiar a demo
                </button>
              </form>
              <form action={cerrarSesionActual}>
                <button
                  role="menuitem"
                  type="submit"
                  className="block w-full border-t border-gray-100 px-4 py-2.5 text-left text-sm text-gray-700 transition hover:bg-gray-50"
                >
                  Cerrar esta sesión
                </button>
              </form>
              <form action={cerrarTodasLasCuentas}>
                <button
                  role="menuitem"
                  type="submit"
                  className="block w-full px-4 py-2.5 text-left text-sm text-red-600 transition hover:bg-red-50"
                >
                  Cerrar todas las cuentas
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
}
