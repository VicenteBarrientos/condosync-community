import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  FileSpreadsheet,
  Sparkles,
} from "lucide-react";
import { DashboardMock } from "./DashboardMock";
import { entrarModoDemo } from "@/lib/actions/demo";

export function Hero() {
  return (
    <section className="landing-hero relative overflow-hidden">
      <div className="landing-hero-grid pointer-events-none absolute inset-0 bg-grid opacity-45 [mask-image:radial-gradient(ellipse_at_top,black_35%,transparent_76%)]" />
      <div className="pointer-events-none absolute inset-0 bg-radial-fade animate-fade-in-slow" />
      <div aria-hidden="true" className="landing-hero-orbit landing-hero-orbit-primary" />
      <div aria-hidden="true" className="landing-hero-orbit landing-hero-orbit-secondary" />
      <div className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-primary/25 blur-3xl animate-blob animate-glow" />
      <div
        className="pointer-events-none absolute -top-10 right-0 h-80 w-80 rounded-full bg-primary-soft/30 blur-3xl animate-blob animate-glow"
        style={{ animationDelay: "-6s" }}
      />
      <div
        className="pointer-events-none absolute left-1/2 top-72 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl animate-glow"
        style={{ animationDelay: "-2.5s" }}
      />

      <div className="relative mx-auto max-w-6xl px-6 pb-16 pt-20 sm:pt-28">
        <div className="mx-auto max-w-3xl text-center">
          <a
            href="#features"
            className="landing-sheen-badge animate-fade-up inline-flex items-center gap-2 rounded-full border border-border bg-background/65 px-3 py-1 text-xs text-muted-foreground shadow-sm backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/25 hover:text-foreground"
            style={{ animationDelay: "0ms" }}
          >
            <Sparkles className="landing-sparkle h-3 w-3 text-primary" />
            Nuevo · Importación de planillas con IA
          </a>

          <h1
            className="animate-fade-up mt-6 text-balance text-5xl font-semibold leading-[1.05] tracking-tight text-foreground sm:text-6xl md:text-7xl"
            style={{ animationDelay: "80ms" }}
          >
            Gastos comunes,{" "}
            <span className="landing-headline-gradient text-gradient-brand">
              en perfecta sincronía.
            </span>
          </h1>

          <p
            className="animate-fade-up mx-auto mt-6 max-w-2xl text-balance text-lg text-muted-foreground"
            style={{ animationDelay: "180ms" }}
          >
            CondoSync administra tu condominio de punta a punta: cálculo verificado,
            avisos automáticos, pagos en línea y portal para residentes — asistido por IA
            en vez de un equipo grande.
          </p>

          <div
            className="animate-fade-up mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
            style={{ animationDelay: "280ms" }}
          >
            <form action={entrarModoDemo} className="w-full sm:w-auto">
              <button
                type="submit"
                className="shimmer-overlay group inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground shadow-elegant transition-all duration-300 hover:-translate-y-0.5 hover:brightness-110 animate-pulse-ring sm:w-auto"
              >
                Probar demo sin registrarme
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </button>
            </form>
            <a
              href="mailto:contacto@condosync.cl?subject=Cotización CondoSync"
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center rounded-full border border-border bg-background px-6 text-sm font-medium text-foreground transition-all hover:-translate-y-0.5 hover:bg-surface"
            >
              Solicitar cotización
            </a>
          </div>

          <p
            className="animate-fade-up mt-4 text-xs text-muted-foreground"
            style={{ animationDelay: "380ms" }}
          >
            Sin tarjeta · Sin instalación · Datos de ejemplo listos
          </p>
        </div>

        <div
          className="animate-fade-up relative mx-auto mt-16 max-w-5xl"
          style={{ animationDelay: "480ms" }}
        >
          <div className="absolute -inset-8 -z-10 rounded-[2.5rem] bg-gradient-to-b from-primary/20 via-primary/5 to-transparent blur-2xl animate-float" />
          <div className="landing-dashboard-stage">
            <div
              aria-hidden="true"
              className="landing-floating-card -left-10 top-24 hidden xl:flex"
              style={{ animationDelay: "-1.8s" }}
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                <FileSpreadsheet className="h-4 w-4" />
              </span>
              <span>
                <strong>Planilla importada</strong>
                <small>Lista para revisar</small>
              </span>
            </div>

            <div
              aria-hidden="true"
              className="landing-floating-card -right-12 top-14 hidden xl:flex"
              style={{ animationDelay: "-4.2s" }}
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-success/15 text-success">
                <BadgeCheck className="h-4 w-4" />
              </span>
              <span>
                <strong>Pago conciliado</strong>
                <small>Registro actualizado</small>
              </span>
            </div>

            <div
              aria-hidden="true"
              className="landing-floating-card -right-8 bottom-20 hidden xl:flex"
              style={{ animationDelay: "-6.1s" }}
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                <BellRing className="h-4 w-4" />
              </span>
              <span>
                <strong>Avisos preparados</strong>
                <small>Email y WhatsApp</small>
              </span>
            </div>

            <DashboardMock />
          </div>
        </div>
      </div>
    </section>
  );
}
