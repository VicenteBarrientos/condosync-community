"use client";

import Image from "next/image";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { entrarModoDemo } from "@/lib/actions/demo";
import type { VaultAccountPublic } from "@/lib/account-vault";

type LoginFormProps = {
  googleLoginEnabled: boolean;
  emailLoginEnabled: boolean;
  addingAccount?: boolean;
  /** Se reparó un enlace Google↔usuario corrupto; hay que volver a elegir la cuenta. */
  repairedLink?: boolean;
  /** Error de NextAuth (?error=), p. ej. OAuthAccountNotLinked. */
  oauthError?: string | null;
  cuentasRecordadas?: VaultAccountPublic[];
};

function mensajeOAuthError(code: string | null | undefined): string | null {
  if (!code) return null;
  if (code === "SessionExpired") {
    return "La sesión de esa cuenta expiró. Iniciá sesión de nuevo con su correo o Google.";
  }
  if (code === "SwitchError") {
    return "No pudimos conectar con el servidor para cambiar de cuenta. Puede ser un problema de conexión temporal con la base de datos. Intentá de nuevo.";
  }
  if (code === "OAuthAccountNotLinked") {
    return "Esa cuenta de Google ya está asociada a otro usuario de CondoSync, o quedó una sesión anterior a medias. Probá de nuevo con «Agregar otra cuenta» desde el menú, o cerrá todas las cuentas y volvé a entrar.";
  }
  if (code === "OAuthCallback" || code === "Callback") {
    return "No se pudo completar el login con Google. Intentá de nuevo.";
  }
  if (code === "AccessDenied") {
    return "Acceso denegado. Revisá que hayas aceptado los permisos de Google.";
  }
  return `No se pudo iniciar sesión (${code}). Intentá de nuevo.`;
}

export function LoginForm({
  googleLoginEnabled,
  emailLoginEnabled,
  addingAccount = false,
  repairedLink = false,
  oauthError = null,
  cuentasRecordadas = [],
}: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [enviandoEmail, setEnviandoEmail] = useState(false);
  const [errorCuenta, setErrorCuenta] = useState<string | null>(null);
  const oauthMsg = mensajeOAuthError(oauthError);

  async function continuarConEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || enviandoEmail) return;
    setEnviandoEmail(true);
    await signIn("email", { email: email.trim(), callbackUrl: "/edificios" });
  }

  function entrarComo(userId: string) {
    setErrorCuenta(null);
    // Hard navigation intencional: el endpoint cambia la cookie de sesión antes del redirect.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/api/auth/switch-account?userId=${userId}`);
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Image src="/logo.svg" alt="" className="mx-auto mb-3 h-12 w-12" width={48} height={48} />
          <h1 className="text-2xl font-bold text-gray-900">CondoSync</h1>
          <p className="mt-1 text-sm text-gray-500">Gestion simple para tu condominio</p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
          <h2 className="mb-1 text-lg font-semibold text-gray-900">
            {addingAccount ? "Agregar otra cuenta" : "Iniciar sesion"}
          </h2>
          <p className="mb-6 text-sm text-gray-500">
            {addingAccount
              ? "Inicia sesión con otra cuenta. La actual quedará guardada en este dispositivo."
              : "Elige como quieres entrar"}
          </p>

          {repairedLink && (
            <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
              Había un enlace incorrecto entre Google y una cuenta de CondoSync. Ya lo
              corregimos: volvé a elegir el perfil de Google de la persona con la que
              querés entrar.
            </p>
          )}

          {oauthMsg && (
            <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
              {oauthMsg}
            </p>
          )}

          {cuentasRecordadas.length > 0 && (
            <div className="mb-6 space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
                {addingAccount
                  ? "O entrar con una cuenta ya guardada"
                  : "Cuentas en este dispositivo"}
              </p>
              {cuentasRecordadas.map((a) => {
                const ini = (a.name ?? a.email).trim().charAt(0).toUpperCase();
                return (
                  <button
                    key={a.userId}
                    type="button"
                    onClick={() => entrarComo(a.userId)}
                    className="flex w-full items-center gap-3 rounded-lg border border-gray-200 px-3 py-2.5 text-left transition hover:border-blue-300 hover:bg-blue-50 disabled:opacity-60"
                  >
                    {a.image ? (
                      <Image
                        src={a.image}
                        alt=""
                        width={36}
                        height={36}
                        className="h-9 w-9 rounded-full object-cover"
                        unoptimized
                      />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700">
                        {ini}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-gray-900">
                        {a.name ?? a.email}
                      </span>
                      {a.name && (
                        <span className="block truncate text-xs text-gray-500">{a.email}</span>
                      )}
                    </span>
                    <span className="ml-auto shrink-0 text-xs font-medium text-blue-600">
                      Entrar
                    </span>
                  </button>
                );
              })}
              {errorCuenta && (
                <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">{errorCuenta}</p>
              )}
              <div className="my-4 flex items-center gap-3">
                <div className="h-px flex-1 bg-gray-200" />
                <span className="text-xs text-gray-400">o usa otra cuenta</span>
                <div className="h-px flex-1 bg-gray-200" />
              </div>
            </div>
          )}

          {addingAccount && errorCuenta && (
            <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">{errorCuenta}</p>
          )}

          <button
            type="button"
            disabled={!googleLoginEnabled}
            onClick={() => {
              if (googleLoginEnabled) {
                // select_account: elegir la cuenta Google propia o una cuenta adicional.
                // from=add ayuda a limpiar UI tras el primer login de esa cuenta.
                signIn(
                  "google",
                  { callbackUrl: addingAccount ? "/edificios?from=add" : "/edificios" },
                  { prompt: "select_account" }
                );
              }
            }}
            className="flex w-full items-center justify-center gap-3 rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 active:bg-gray-100 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none"
          >
            <GoogleIcon />
            Continuar con Google
          </button>

          {!googleLoginEnabled && (
            <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
              Google esta deshabilitado en este entorno local porque faltan credenciales OAuth reales.
            </p>
          )}

          {emailLoginEnabled && (
            <>
              <div className="my-4 flex items-center gap-3">
                <div className="h-px flex-1 bg-gray-200" />
                <span className="text-xs text-gray-400">o</span>
                <div className="h-px flex-1 bg-gray-200" />
              </div>

              <form onSubmit={continuarConEmail} className="space-y-2">
                <label htmlFor="email" className="sr-only">
                  Correo electronico
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  placeholder="persona@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  disabled={enviandoEmail}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 active:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {enviandoEmail ? "Enviando link…" : "✉ Continuar con mi email"}
                </button>
              </form>
              <p className="mt-2 text-center text-xs text-gray-400">
                Te mandamos un link de acceso, sin contraseña que recordar
              </p>
            </>
          )}

          {!addingAccount && (
            <>
              <div className="my-4 flex items-center gap-3">
                <div className="h-px flex-1 bg-gray-200" />
                <span className="text-xs text-gray-400">o</span>
                <div className="h-px flex-1 bg-gray-200" />
              </div>

              <form action={entrarModoDemo}>
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-blue-700 active:bg-blue-800"
                >
                  Probar demo
                </button>
              </form>
              <p className="mt-2 text-center text-xs text-gray-400">
                Explora la app con datos de ejemplo, sin registrarte
              </p>
            </>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-gray-400">
          Al ingresar aceptas los terminos de uso de CondoSync
        </p>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
        fill="#4285F4"
      />
      <path
        d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
        fill="#34A853"
      />
      <path
        d="M3.964 10.707A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.707V4.961H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.039l3.007-2.332z"
        fill="#FBBC05"
      />
      <path
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.961L3.964 7.293C4.672 5.163 6.656 3.58 9 3.58z"
        fill="#EA4335"
      />
    </svg>
  );
}
