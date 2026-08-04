import type { Metadata } from "next";
import { BrandBackground } from "@/components/brand-background";

export const metadata: Metadata = {
  title: "Portal de residentes",
  description: "Ingresa al portal de residentes de tu condominio con un link de acceso, sin contraseña.",
  alternates: { canonical: "/portal/login" },
};

export default function PortalLoginLayout({ children }: { children: React.ReactNode }) {
  return <BrandBackground>{children}</BrandBackground>;
}
