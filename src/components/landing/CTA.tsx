import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";

const particles = [
  { left: "8%", top: "22%", delay: "-1s", duration: "7s" },
  { left: "18%", top: "72%", delay: "-4.5s", duration: "8s" },
  { left: "31%", top: "16%", delay: "-3s", duration: "6.5s" },
  { left: "68%", top: "19%", delay: "-5.2s", duration: "8.5s" },
  { left: "82%", top: "68%", delay: "-2.2s", duration: "7.4s" },
  { left: "92%", top: "28%", delay: "-6s", duration: "9s" },
];

export function CTA() {
  return (
    <section id="demo" className="reveal-on-scroll mx-auto max-w-6xl px-6 pb-24">
      <div className="landing-cta relative overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-primary via-primary to-primary-soft bg-[length:200%_200%] px-8 py-16 text-center shadow-elegant animate-gradient">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-20" />
        <div className="pointer-events-none absolute -top-20 -right-20 h-72 w-72 rounded-full bg-white/20 blur-3xl animate-glow" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-white/10 blur-3xl animate-float-slower" />
        <div aria-hidden="true" className="landing-cta-orbit" />
        {particles.map((particle, index) => (
          <span
            key={index}
            aria-hidden="true"
            className="landing-cta-particle"
            style={{
              left: particle.left,
              top: particle.top,
              animationDelay: particle.delay,
              animationDuration: particle.duration,
            }}
          />
        ))}

        <Sparkles
          aria-hidden="true"
          className="landing-sparkle relative mx-auto mb-4 h-6 w-6 text-primary-foreground/70"
        />
        <h2 className="relative text-4xl font-semibold tracking-tight text-primary-foreground sm:text-5xl">
          ¿Administras un condominio?
        </h2>
        <p className="relative mx-auto mt-4 max-w-xl text-primary-foreground/85">
          Prueba CondoSync gratis con datos de ejemplo, o entra con tu cuenta de Google
          para empezar con el tuyo — sin compromiso.
        </p>
        <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/login"
            className="shimmer-overlay group inline-flex h-11 items-center gap-2 rounded-full bg-background px-6 text-sm font-medium text-foreground shadow-lg transition-all duration-300 hover:-translate-y-0.5 hover:brightness-95"
          >
            Iniciar sesión
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Link
            href="/portal/login"
            className="inline-flex h-11 items-center rounded-full border border-primary-foreground/30 bg-transparent px-6 text-sm font-medium text-primary-foreground transition-all duration-300 hover:-translate-y-0.5 hover:bg-primary-foreground/10"
          >
            Soy residente
          </Link>
        </div>
      </div>
    </section>
  );
}
