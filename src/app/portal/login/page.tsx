"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { solicitarAccesoResidente } from "@/lib/actions/portal-auth";
import { initialFormState } from "@/lib/actions/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const ERRORES: Record<string, string> = {
  falta_token: "El link no es válido. Pide uno nuevo abajo.",
  token_invalido: "Ese link ya venció o ya se usó. Pide uno nuevo abajo.",
  google_error: "No pudimos completar el ingreso con Google. Probá de nuevo.",
  google_no_registrado: "Ese Google no está asociado a ningún residente. Probá con tu email abajo, o contacta a tu administrador.",
};

function ErrorDelLink() {
  const params = useSearchParams();
  const errorLink = params.get("error");
  if (!errorLink || !ERRORES[errorLink]) return null;
  return <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">{ERRORES[errorLink]}</p>;
}

export default function PortalLoginPage() {
  const [state, formAction, pending] = useActionState(solicitarAccesoResidente, initialFormState);

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Image src="/logo.svg" alt="" className="mx-auto mb-3 h-12 w-12" width={48} height={48} />
          <h1 className="text-2xl font-bold text-gray-900">Portal de residentes</h1>
          <p className="mt-1 text-sm text-gray-500">Revisa tu estado de cuenta y los avisos de tu edificio</p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
          {state.ok ? (
            <div className="text-center">
              <p className="text-3xl">📬</p>
              <p className="mt-3 text-sm text-gray-700">
                Si ese correo está registrado por tu administrador, te enviamos un link para entrar. Revisa tu bandeja
                (y el spam).
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <Suspense fallback={null}>
                <ErrorDelLink />
              </Suspense>
              <a
                href="/portal/login/google"
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                  <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.47c-.28 1.5-1.13 2.77-2.4 3.62v3.01h3.89c2.27-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.89-3.01c-1.08.72-2.46 1.15-4.04 1.15-3.1 0-5.73-2.09-6.67-4.9H1.3v3.1C3.27 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.33 14.34A7.2 7.2 0 0 1 4.96 12c0-.81.14-1.6.37-2.34v-3.1H1.3A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.3 5.44l4.03-3.1z" />
                  <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.94 1.19 15.24 0 12 0 7.31 0 3.27 2.7 1.3 6.56l4.03 3.1c.94-2.81 3.57-4.89 6.67-4.89z" />
                </svg>
                Entrar con Google
              </a>
              <div className="flex items-center gap-3 text-xs text-gray-400">
                <div className="h-px flex-1 bg-gray-200" />o<div className="h-px flex-1 bg-gray-200" />
              </div>
              <form action={formAction} className="space-y-4">
                <Input
                  label="Tu email"
                  name="email"
                  type="email"
                  required
                  placeholder="persona@example.com"
                  hint="El mismo que le diste a tu administrador."
                />
                {state.error && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
                    {state.error}
                  </p>
                )}
                <Button type="submit" disabled={pending} className="w-full">
                  {pending ? "Enviando…" : "Enviarme el link de acceso"}
                </Button>
              </form>
              <p className="text-center text-xs text-gray-400">
                ¿Tenés un código de tu administrador?{" "}
                <Link href="/portal/login/password" className="font-medium text-blue-600 hover:underline">
                  Activar contraseña
                </Link>
              </p>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-gray-400">
          ¿Eres administrador?{" "}
          <a href="/login" className="font-medium text-blue-600 hover:underline">
            Entra por aquí
          </a>
        </p>
      </div>
    </div>
  );
}
