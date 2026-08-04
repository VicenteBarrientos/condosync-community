import { Calculator, Wand2, MessageSquare, CreditCard, Home, FileBarChart } from "lucide-react";

const features = [
  {
    icon: Calculator,
    title: "Cálculo verificado",
    body: "Partidas, coeficientes, fondo de reserva e interés por mora — calculado igual que en tus planillas, sin errores de fórmula.",
  },
  {
    icon: Wand2,
    title: "Importación con IA",
    body: "Arrastra tu Excel real y la IA identifica unidades, residentes, coeficientes y meses completos — sin cargar nada a mano.",
  },
  {
    icon: MessageSquare,
    title: "Avisos automáticos",
    body: "WhatsApp y email a morosos con un clic, con el desglose y los datos bancarios ya incluidos.",
  },
  {
    icon: CreditCard,
    title: "Pagos en línea",
    body: "Cada residente paga su cuota directo desde el portal, vía Mercado Pago — sin fricción, sin transferencias manuales.",
  },
  {
    icon: Home,
    title: "Portal de residentes",
    body: "Estado de cuenta, comunicados, solicitudes, reservas de espacios y votaciones — sin contraseña, con link de acceso.",
  },
  {
    icon: FileBarChart,
    title: "Reportes y certificados",
    body: "Recaudación histórica, deuda vigente por unidad y certificados de gastos comunes al día, listos para imprimir.",
  },
];

export function FeatureGrid() {
  return (
    <section id="features" className="reveal-on-scroll relative mx-auto max-w-6xl px-6 py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-10 h-72 w-72 rounded-full bg-primary/10 blur-3xl animate-glow"
      />
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-medium uppercase tracking-widest text-primary">Producto</p>
        <h2 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
          Todo lo que necesita un administrador moderno
        </h2>
        <p className="mt-4 text-lg text-muted-foreground">
          Diseñado para condominios en Chile — desde el cálculo hasta el cobro, en un solo lugar.
        </p>
      </div>

      <div className="reveal-stagger landing-feature-grid mt-14 grid gap-px overflow-hidden rounded-2xl border border-border bg-border shadow-card sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f, i) => (
          <div
            key={f.title}
            className="landing-feature-card animate-fade-up group relative isolate overflow-hidden bg-card p-8 transition-all duration-500 hover:-translate-y-1 hover:bg-surface/40"
            style={{
              animationDelay: `${i * 70}ms`,
              ["--feature-delay" as string]: `${i * -1.1}s`,
            }}
          >
            <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100">
              <div className="absolute -inset-px rounded-none bg-gradient-to-br from-primary/10 via-transparent to-transparent" />
            </div>
            <div className="landing-icon-orbit relative mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-all duration-500 group-hover:scale-110 group-hover:rotate-3 group-hover:shadow-elegant">
              <f.icon className="h-5 w-5" />
            </div>
            <h3 className="relative text-base font-semibold">{f.title}</h3>
            <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
