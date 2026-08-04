import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { requireResidente } from "@/lib/residente-session";
import { salirPortalResidente } from "@/lib/actions/portal-auth";
import { BrandBackground } from "@/components/brand-background";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Layout del portal de residentes: exige sesión de residente (magic link), header propio.
 *  Vive en un route group para NO envolver /portal/login ni /portal/verificar (públicas). */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const residente = await requireResidente();

  return (
    <BrandBackground>
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/portal" className="flex items-center gap-2">
            <Image src="/logo.svg" alt="" className="h-8 w-8" width={32} height={32} />
            <span className="font-semibold text-gray-900">CondoSync</span>
          </Link>
          <div className="flex items-center gap-3">
            <div className="text-right text-xs text-gray-500">
              <p className="font-medium text-gray-900">{residente.nombre}</p>
              <p>
                Unidad {residente.unidad.numero} · {residente.unidad.condominio.nombre}
              </p>
            </div>
            <form action={salirPortalResidente}>
              <button type="submit" className="text-xs font-medium text-gray-400 transition hover:text-gray-600">
                Salir
              </button>
            </form>
          </div>
        </div>
      </header>

      <nav className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-3xl gap-1 overflow-x-auto px-4 py-2 text-sm sm:px-6">
          <Link href="/portal" className="rounded-lg px-3 py-1.5 text-gray-600 transition hover:bg-gray-50 hover:text-gray-900">
            Inicio
          </Link>
          <Link href="/portal/solicitudes" className="rounded-lg px-3 py-1.5 text-gray-600 transition hover:bg-gray-50 hover:text-gray-900">
            Solicitudes
          </Link>
          <Link href="/portal/reservas" className="rounded-lg px-3 py-1.5 text-gray-600 transition hover:bg-gray-50 hover:text-gray-900">
            Reservas
          </Link>
          <Link href="/portal/votaciones" className="rounded-lg px-3 py-1.5 text-gray-600 transition hover:bg-gray-50 hover:text-gray-900">
            Votaciones
          </Link>
          <Link href="/portal/perfil" className="rounded-lg px-3 py-1.5 text-gray-600 transition hover:bg-gray-50 hover:text-gray-900">
            Perfil
          </Link>
        </div>
      </nav>

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">{children}</main>
    </BrandBackground>
  );
}
