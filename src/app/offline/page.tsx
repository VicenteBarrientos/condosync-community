import type { Metadata } from "next";
import Link from "next/link";
import { BrandBackground } from "@/components/brand-background";

export const metadata: Metadata = {
  title: "Sin conexión | CondoSync",
};

export default function OfflinePage() {
  return (
    <BrandBackground>
      <main className="flex min-h-screen items-center justify-center px-6 py-12">
        <section className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <span className="text-2xl font-semibold">CS</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-normal text-gray-950">Sin conexión</h1>
          <p className="mt-3 text-sm leading-6 text-gray-600">
            CondoSync necesita internet para cargar datos actualizados del condominio. Revisa tu conexión y vuelve a
            intentarlo.
          </p>
          <Link
            className="mt-6 inline-flex h-10 items-center justify-center rounded-md bg-blue-600 px-4 text-sm font-medium text-white transition hover:bg-blue-700"
            href="/"
          >
            Reintentar
          </Link>
        </section>
      </main>
    </BrandBackground>
  );
}
