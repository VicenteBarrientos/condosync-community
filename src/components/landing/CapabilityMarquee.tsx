import {
  BadgeCheck,
  Bot,
  Building2,
  CircleDollarSign,
  FileSpreadsheet,
  MessagesSquare,
} from "lucide-react";

const capabilities = [
  { icon: FileSpreadsheet, label: "Importación inteligente" },
  { icon: BadgeCheck, label: "Cálculo verificado" },
  { icon: CircleDollarSign, label: "Pagos conciliados" },
  { icon: MessagesSquare, label: "Avisos automáticos" },
  { icon: Building2, label: "Portal de residentes" },
  { icon: Bot, label: "Asistencia con IA" },
];

export function CapabilityMarquee() {
  return (
    <section
      aria-label="Capacidades de CondoSync"
      className="relative z-10 overflow-hidden border-y border-border/70 bg-background/75 py-4 backdrop-blur-xl"
    >
      <div className="landing-marquee-mask">
        <div className="animate-marquee flex w-max items-center">
          {[0, 1].map((copy) => (
            <div
              key={copy}
              aria-hidden={copy === 1}
              className="flex shrink-0 items-center"
            >
              {capabilities.map((capability) => (
                <div
                  key={`${copy}-${capability.label}`}
                  className="group flex items-center gap-3 px-7 text-sm font-medium text-muted-foreground"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-full border border-primary/15 bg-primary/5 text-primary transition-all duration-500 group-hover:scale-110 group-hover:border-primary/35 group-hover:bg-primary/10">
                    <capability.icon className="h-4 w-4" />
                  </span>
                  <span className="whitespace-nowrap">{capability.label}</span>
                  <span className="ml-4 h-1 w-1 rounded-full bg-primary/35" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
