import { Wand2, CheckCircle2, Send } from "lucide-react";

const steps = [
  {
    n: "01",
    icon: Wand2,
    title: "Sube tu planilla actual",
    body: "Arrastra tu Excel de gastos comunes. La IA identifica unidades, residentes y coeficientes automáticamente.",
  },
  {
    n: "02",
    icon: CheckCircle2,
    title: "Revisa y publica",
    body: "Verifica el cálculo — partidas, fondo de reserva, mora — y publica el período con un clic.",
  },
  {
    n: "03",
    icon: Send,
    title: "Cobra en piloto automático",
    body: "Envío de avisos, pagos en línea y conciliación ocurren solos. Tú solo revisas los resultados.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="reveal-on-scroll relative mx-auto max-w-6xl px-6 py-24">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-medium uppercase tracking-widest text-primary">Cómo funciona</p>
        <h2 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
          En marcha en menos de una tarde
        </h2>
      </div>

      <div className="relative mt-14">
        {/* Animated SVG workflow line — desktop only */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 top-14 hidden h-6 w-full overflow-visible md:block"
          viewBox="0 0 1000 24"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="wf" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0" />
              <stop offset="50%" stopColor="var(--primary)" stopOpacity="0.8" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M60 12 C 260 -6, 460 30, 660 12 S 940 -4, 940 12"
            fill="none"
            stroke="url(#wf)"
            strokeWidth="1.5"
            strokeLinecap="round"
            className="animate-draw"
            style={{ ["--dash" as string]: "1200" }}
          />
          <circle className="landing-motion-particle" r="4" fill="var(--primary-soft)">
            <animateMotion
              dur="5.5s"
              repeatCount="indefinite"
              path="M60 12 C 260 -6, 460 30, 660 12 S 940 -4, 940 12"
            />
          </circle>
          <circle className="landing-motion-particle" r="2.5" fill="var(--primary)">
            <animateMotion
              begin="-2.75s"
              dur="5.5s"
              repeatCount="indefinite"
              path="M60 12 C 260 -6, 460 30, 660 12 S 940 -4, 940 12"
            />
          </circle>
        </svg>

        <div className="reveal-stagger relative grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <div
              key={s.n}
              className="landing-process-card animate-fade-up group relative overflow-hidden rounded-2xl border border-border bg-card p-8 hover-lift hover-glow"
              style={{
                animationDelay: `${i * 140}ms`,
                ["--process-delay" as string]: `${i * -1.8}s`,
              }}
            >
              <span aria-hidden="true" className="landing-process-signal" />
              <div className="flex items-center justify-between">
                <div className="text-sm font-medium text-primary">{s.n}</div>
                <div className="landing-icon-orbit inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary transition-transform duration-500 group-hover:rotate-6 group-hover:scale-110">
                  <s.icon className="h-4 w-4" />
                </div>
              </div>
              <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
