"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useState } from "react";
import { iniciarSesionConPassword, crearPasswordConCodigo } from "@/lib/actions/portal-auth";
import { initialFormState } from "@/lib/actions/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function PortalLoginPasswordPage() {
  const [modo, setModo] = useState<"entrar" | "activar">("entrar");
  const [loginState, loginAction, loginPending] = useActionState(iniciarSesionConPassword, initialFormState);
  const [activarState, activarAction, activarPending] = useActionState(crearPasswordConCodigo, initialFormState);

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Image src="/logo.svg" alt="" className="mx-auto mb-3 h-12 w-12" width={48} height={48} />
          <h1 className="text-2xl font-bold text-gray-900">Portal de residentes</h1>
          <p className="mt-1 text-sm text-gray-500">
            {modo === "entrar" ? "Entrá con tu email y contraseña." : "Activá tu contraseña con el código de tu administrador."}
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
          <div className="mb-5 flex rounded-lg bg-gray-100 p-1 text-sm font-medium">
            <button
              type="button"
              onClick={() => setModo("entrar")}
              className={`flex-1 rounded-md py-1.5 transition ${modo === "entrar" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}
            >
              Ya tengo contraseña
            </button>
            <button
              type="button"
              onClick={() => setModo("activar")}
              className={`flex-1 rounded-md py-1.5 transition ${modo === "activar" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}
            >
              Tengo un código
            </button>
          </div>

          {modo === "entrar" ? (
            <form action={loginAction} className="space-y-4">
              <Input label="Tu email" name="email" type="email" required placeholder="persona@example.com" />
              <Input label="Contraseña" name="password" type="password" required placeholder="••••••••" />
              {loginState.error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
                  {loginState.error}
                </p>
              )}
              <Button type="submit" disabled={loginPending} className="w-full">
                {loginPending ? "Entrando…" : "Entrar"}
              </Button>
            </form>
          ) : (
            <form action={activarAction} className="space-y-4">
              <p className="text-xs text-gray-500">
                Tu administrador te dio un código de acceso (algo como <span className="font-mono">7F3K-9XQ2</span>).
                Usalo acá junto con el mismo email que le diste, y elegí una contraseña.
              </p>
              <Input label="Tu email" name="email" type="email" required placeholder="persona@example.com" />
              <Input label="Código de tu administrador" name="codigo" required placeholder="7F3K-9XQ2" />
              <Input label="Elegí una contraseña" name="password" type="password" required minLength={8} placeholder="Mínimo 8 caracteres" />
              <Input label="Repetila" name="confirmar" type="password" required minLength={8} placeholder="Mínimo 8 caracteres" />
              {activarState.error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
                  {activarState.error}
                </p>
              )}
              <Button type="submit" disabled={activarPending} className="w-full">
                {activarPending ? "Activando…" : "Crear contraseña y entrar"}
              </Button>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-gray-400">
          <Link href="/portal/login" className="font-medium text-blue-600 hover:underline">
            ← Volver a las otras formas de entrar
          </Link>
        </p>
      </div>
    </div>
  );
}
