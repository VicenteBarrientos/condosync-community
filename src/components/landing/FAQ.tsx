const faqs = [
  {
    q: "¿Necesito instalar algo?",
    a: "No. CondoSync funciona 100% en el navegador. Los residentes tampoco descargan nada — reciben un link de acceso.",
  },
  {
    q: "¿Puedo importar mi Excel actual?",
    a: "Sí. La IA lee tu planilla y detecta unidades, residentes, coeficientes y meses completos, sin cargar nada a mano.",
  },
  {
    q: "¿Cómo cobran los residentes?",
    a: "Cada residente paga desde el portal con Mercado Pago. El pago se concilia automáticamente en tu estado financiero.",
  },
  {
    q: "¿Sirve para condominios chicos y edificios grandes?",
    a: "Sí. Desde comunidades de 8 unidades hasta condominios de más de 300. El precio se arma según el tamaño.",
  },
  {
    q: "¿Los datos están seguros?",
    a: "Todo se guarda cifrado y respaldado. Solo tú y tu comité tienen acceso al detalle financiero del edificio.",
  },
];

export function FAQ() {
  return (
    <section id="faq" className="reveal-on-scroll relative mx-auto max-w-3xl px-6 py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-24 h-72 w-72 rounded-full bg-primary/8 blur-3xl animate-float-slower"
      />
      <div className="text-center">
        <p className="text-xs font-medium uppercase tracking-widest text-primary">Preguntas frecuentes</p>
        <h2 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
          Lo que suelen preguntar
        </h2>
      </div>

      <div className="landing-faq-card relative mt-12 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card/95 shadow-card backdrop-blur">
        {faqs.map((f) => (
          <details
            key={f.q}
            className="landing-faq-item group px-6 py-5 transition-colors open:bg-primary/[0.025] [&_summary::-webkit-details-marker]:hidden"
          >
            <summary className="flex cursor-pointer items-center justify-between gap-4 text-left text-sm font-medium">
              {f.q}
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition-all duration-300 group-hover:border-primary/30 group-hover:text-primary group-open:rotate-45 group-open:border-primary/30 group-open:bg-primary/10 group-open:text-primary">
                +
              </span>
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
