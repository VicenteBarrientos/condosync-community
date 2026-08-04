import { Check } from "lucide-react";

const included = [
  "Cálculo de gastos comunes ilimitado",
  "Importación con IA de planillas Excel",
  "Portal de residentes sin contraseña",
  "Avisos por WhatsApp y email",
  "Pagos en línea con Mercado Pago",
  "Reportes y certificados",
  "Sin cobro por unidad ni por residente",
  "Soporte por WhatsApp",
];

export function Pricing() {
  return (
    <section id="pricing" className="reveal-on-scroll relative mx-auto max-w-6xl px-6 py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/3 top-1/2 h-80 w-80 -translate-y-1/2 rounded-full bg-primary/10 blur-3xl animate-glow"
      />
      <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
        <div className="relative">
          <p className="text-xs font-medium uppercase tracking-widest text-primary">Precio a medida</p>
          <h2 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
            Cada edificio es distinto
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Escríbenos y te armamos una propuesta según el tamaño de tu condominio.
            Sin letra chica, sin cobros por residente, sin sorpresas.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <a
              href="mailto:contacto@condosync.cl?subject=Cotización CondoSync"
              className="shimmer-overlay inline-flex h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground shadow-elegant transition-all duration-300 hover:-translate-y-0.5 hover:brightness-110"
            >
              Solicitar cotización
            </a>
            <a
              href="#demo"
              className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-background px-6 text-sm font-medium text-foreground transition-all duration-300 hover:-translate-y-0.5 hover:bg-surface"
            >
              Probar demo gratis
            </a>
          </div>
        </div>

        <div className="landing-border-beam landing-pricing-card relative overflow-hidden rounded-2xl border border-border bg-card/95 p-8 shadow-card backdrop-blur">
          <div
            aria-hidden="true"
            className="absolute -right-16 -top-16 h-44 w-44 rounded-full bg-primary/10 blur-2xl animate-float"
          />
          <div className="relative text-sm font-medium text-primary">Incluido en todos los planes</div>
          <ul className="relative mt-5 grid gap-3 sm:grid-cols-2">
            {included.map((i) => (
              <li key={i} className="landing-included-item flex items-start gap-2 text-sm text-foreground">
                <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <Check className="h-3 w-3" />
                </span>
                {i}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
