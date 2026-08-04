import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Providers } from "@/components/providers";
import { ServiceWorkerRegistrar } from "@/components/pwa/service-worker-registrar";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const DESCRIPCION =
  "Gestion de gastos comunes para administradores de condominios en Chile: calculo verificado, avisos automaticos, pagos en linea y portal de residentes.";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.condosync.cl"),
  applicationName: "CondoSync",
  title: { default: "CondoSync - Gastos comunes al dia, sin planillas", template: "%s - CondoSync" },
  description: DESCRIPCION,
  keywords: [
    "gastos comunes",
    "administracion de condominios",
    "gastos comunes Chile",
    "software condominios",
    "cobro gastos comunes",
    "administrador de edificios",
    "portal de residentes",
  ],
  authors: [{ name: "CondoSync" }],
  category: "business",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
  openGraph: {
    title: "CondoSync - Gastos comunes al dia, sin planillas",
    description: DESCRIPCION,
    url: "https://www.condosync.cl",
    siteName: "CondoSync",
    locale: "es_CL",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "CondoSync - Gastos comunes al dia, sin planillas",
    description: DESCRIPCION,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2563eb",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${geist.variable} h-full antialiased`}>
      <body className="min-h-full bg-gray-50 text-gray-900">
        <ServiceWorkerRegistrar />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
