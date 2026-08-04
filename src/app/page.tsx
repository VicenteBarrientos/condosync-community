import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { Nav } from "@/components/landing/Nav";
import { Hero } from "@/components/landing/Hero";
import { CapabilityMarquee } from "@/components/landing/CapabilityMarquee";
import { FeatureGrid } from "@/components/landing/FeatureGrid";
import { ProblemSection } from "@/components/landing/ProblemSection";
import { ArchitectureFlow } from "@/components/landing/ArchitectureFlow";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { Pricing } from "@/components/landing/Pricing";
import { FAQ } from "@/components/landing/FAQ";
import { CTA } from "@/components/landing/CTA";
import { Footer } from "@/components/landing/Footer";
import { LandingMotion } from "@/components/landing/LandingMotion";

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "CondoSync",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  url: "https://www.condosync.cl",
  description:
    "Gestión de gastos comunes para administradores de condominios en Chile: cálculo verificado, avisos automáticos, pagos en línea y portal de residentes.",
  inLanguage: "es-CL",
  areaServed: { "@type": "Country", name: "Chile" },
};

export default async function Home() {
  const user = await getCurrentUser();
  if (user) redirect("/edificios");

  return (
    <div className="landing-shell relative isolate min-h-screen bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <LandingMotion />
      <div aria-hidden="true" className="landing-pointer-glow" />
      <Nav />
      <main className="relative z-10">
        <Hero />
        <CapabilityMarquee />
        <FeatureGrid />
        <ProblemSection />
        <ArchitectureFlow />
        <HowItWorks />
        <Pricing />
        <FAQ />
        <CTA />
      </main>
      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
