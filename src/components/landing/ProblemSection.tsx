import { AlertTriangle, ArrowRight, Check, Sparkles } from "lucide-react";

const before = [
  "Planillas de Excel con fórmulas rotas",
  "Cobrar por WhatsApp uno por uno",
  "Transferencias que nadie concilia",
  "Certificados hechos a mano",
];
const after = [
  "Cálculo verificado en segundos",
  "Avisos automáticos y masivos",
  "Pagos conciliados en línea",
  "Certificados listos para imprimir",
];

export function ProblemSection() {
  return (
    <section className="reveal-on-scroll relative overflow-hidden bg-surface/60">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid opacity-35 [mask-image:linear-gradient(to_bottom,transparent,black_20%,black_80%,transparent)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-24 h-72 w-72 rounded-full bg-muted-foreground/10 blur-3xl animate-float-slower"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 bottom-10 h-80 w-80 rounded-full bg-primary/15 blur-3xl animate-glow"
      />

      <div className="relative mx-auto max-w-6xl px-6 py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-primary">De caos a control</p>
          <h2 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
            Deja atrás la planilla eterna
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Reemplaza herramientas dispersas por un sistema pensado para condominios chilenos.
          </p>
        </div>

        <div className="relative mt-14 grid gap-6 md:grid-cols-2">
          <div className="landing-problem-before hover-lift rounded-2xl border border-border bg-background/90 p-8 backdrop-blur">
            <div className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <AlertTriangle className="h-4 w-4" /> Cómo se administra hoy
            </div>
            <ul className="space-y-3">
              {before.map((i, index) => (
                <li
                  key={i}
                  className="landing-list-item flex items-start gap-3 text-sm text-muted-foreground line-through decoration-muted-foreground/40"
                  style={{ animationDelay: `${index * 90}ms` }}
                >
                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-muted-foreground/50" />
                  {i}
                </li>
              ))}
            </ul>
          </div>

          <div
            aria-hidden="true"
            className="landing-transform-node absolute left-1/2 top-1/2 z-10 hidden h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-primary/20 bg-background text-primary shadow-elegant md:flex"
          >
            <ArrowRight className="h-5 w-5" />
          </div>

          <div className="landing-border-beam hover-lift rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/8 via-background to-transparent p-8 shadow-card">
            <Sparkles
              aria-hidden="true"
              className="landing-sparkle absolute right-6 top-6 h-5 w-5 text-primary/35"
            />
            <div className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-primary">
              <Check className="h-4 w-4" /> Con CondoSync
            </div>
            <ul className="space-y-3">
              {after.map((i, index) => (
                <li
                  key={i}
                  className="landing-list-item flex items-start gap-3 text-sm text-foreground"
                  style={{ animationDelay: `${index * 90 + 120}ms` }}
                >
                  <Check className="mt-0.5 h-4 w-4 text-primary" />
                  {i}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
