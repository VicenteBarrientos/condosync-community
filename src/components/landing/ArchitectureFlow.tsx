"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowDown,
  CreditCard,
  FileDown,
  FileSpreadsheet,
  House,
  Inbox,
  LayoutDashboard,
  Mail,
  MessageCircle,
  Pause,
  Play,
  Printer,
} from "lucide-react";
import { CondoSyncLogo } from "./CondoSyncLogo";

type StageId = "importar" | "entregar" | "conciliar";
type NodeId =
  | "importador"
  | "lector"
  | "pagos"
  | "administrador"
  | "residente"
  | "email"
  | "whatsapp"
  | "exportador"
  | "impresora";

type ArchitectureNode = {
  id: NodeId;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  position: string;
};

type AnimatedPath = {
  d: string;
  delay: string;
};

type FlowStage = {
  id: StageId;
  tab: string;
  eyebrow: string;
  title: string;
  description: string;
  packet: string;
  coreStatus: string;
  inputLabel: string;
  outputLabel: string;
  sources: NodeId[];
  targets: NodeId[];
  paths: AnimatedPath[];
};

const PATHS = {
  importadorCore: "M240 113 C310 113 318 275 370 275",
  lectorCore: "M240 273 C305 273 320 275 370 275",
  pagosCore: "M240 433 C310 433 318 275 370 275",
  coreAdministrador: "M630 275 C692 275 706 75 767 75",
  administradorCore: "M767 75 C706 75 692 275 630 275",
  coreResidente: "M630 275 C692 275 706 161 767 161",
  coreEmail: "M630 275 C692 275 706 247 767 247",
  coreWhatsapp: "M630 275 C692 275 706 333 767 333",
  coreExportador: "M630 275 C692 275 706 419 767 419",
  coreImpresora: "M630 275 C692 275 706 505 767 505",
} as const;

const INPUT_NODES: ArchitectureNode[] = [
  {
    id: "importador",
    title: "Importador IA",
    subtitle: "Excel y planillas",
    icon: FileSpreadsheet,
    position: "left-[5%] top-[76px]",
  },
  {
    id: "lector",
    title: "Lector de mails",
    subtitle: "Avisos bancarios · LedgerMail",
    icon: Inbox,
    position: "left-[5%] top-[236px]",
  },
  {
    id: "pagos",
    title: "Pagos en línea",
    subtitle: "Webpay · Mercado Pago",
    icon: CreditCard,
    position: "left-[5%] top-[396px]",
  },
];

const OUTPUT_NODES: ArchitectureNode[] = [
  {
    id: "administrador",
    title: "Dashboard administrador",
    subtitle: "Control y revisión",
    icon: LayoutDashboard,
    position: "right-[4.5%] top-[38px]",
  },
  {
    id: "residente",
    title: "Portal residente",
    subtitle: "Cuenta, pagos y documentos",
    icon: House,
    position: "right-[4.5%] top-[124px]",
  },
  {
    id: "email",
    title: "Email",
    subtitle: "Cobros y comunicaciones",
    icon: Mail,
    position: "right-[4.5%] top-[210px]",
  },
  {
    id: "whatsapp",
    title: "WhatsApp",
    subtitle: "Avisos preparados",
    icon: MessageCircle,
    position: "right-[4.5%] top-[296px]",
  },
  {
    id: "exportador",
    title: "Exportador",
    subtitle: "PDF y checklist",
    icon: FileDown,
    position: "right-[4.5%] top-[382px]",
  },
  {
    id: "impresora",
    title: "Impresión",
    subtitle: "Colillas listas para entregar",
    icon: Printer,
    position: "right-[4.5%] top-[468px]",
  },
];

const ALL_NODES = [...INPUT_NODES, ...OUTPUT_NODES];

const BASE_PATHS = [
  PATHS.importadorCore,
  PATHS.lectorCore,
  PATHS.pagosCore,
  PATHS.coreAdministrador,
  PATHS.coreResidente,
  PATHS.coreEmail,
  PATHS.coreWhatsapp,
  PATHS.coreExportador,
  PATHS.coreImpresora,
];

const STAGES: FlowStage[] = [
  {
    id: "importar",
    tab: "Importar y calcular",
    eyebrow: "01 · Preparar el mes",
    title: "De la planilla al período listo para publicar",
    description:
      "La IA ordena la información, CondoSync valida el período y calcula cada cobro antes de mostrarlo al administrador.",
    packet: "Planilla julio.xlsx",
    coreStatus: "Validando partidas y calculando cobros",
    inputLabel: "Entra información",
    outputLabel: "Queda listo para revisar",
    sources: ["importador"],
    targets: ["administrador"],
    paths: [
      { d: PATHS.importadorCore, delay: "0s" },
      { d: PATHS.coreAdministrador, delay: "1.55s" },
    ],
  },
  {
    id: "entregar",
    tab: "Publicar y entregar",
    eyebrow: "02 · Comunicar los cobros",
    title: "Un período confirmado llega por cada canal",
    description:
      "El administrador publica y CondoSync prepara la experiencia del residente, los avisos digitales y los documentos para conserjería.",
    packet: "Cobro julio · $185.400",
    coreStatus: "Publicando y preparando entregas",
    inputLabel: "El administrador confirma",
    outputLabel: "Cada residente recibe su cobro",
    sources: ["administrador"],
    targets: ["residente", "email", "whatsapp", "exportador", "impresora"],
    paths: [
      { d: PATHS.administradorCore, delay: "0s" },
      { d: PATHS.coreResidente, delay: "1.35s" },
      { d: PATHS.coreEmail, delay: "1.6s" },
      { d: PATHS.coreWhatsapp, delay: "1.85s" },
      { d: PATHS.coreExportador, delay: "2.1s" },
      { d: PATHS.coreImpresora, delay: "2.35s" },
    ],
  },
  {
    id: "conciliar",
    tab: "Leer y conciliar",
    eyebrow: "03 · Reconocer los pagos",
    title: "El pago vuelve convertido en información útil",
    description:
      "LedgerMail lee el aviso de transferencia y los pagos en línea llegan directo; CondoSync identifica la unidad y actualiza ambos portales.",
    packet: "Transferencia · $185.400",
    coreStatus: "Identificando unidad y conciliando pago",
    inputLabel: "Llegan señales de pago",
    outputLabel: "El estado se actualiza",
    sources: ["lector", "pagos"],
    targets: ["administrador", "residente"],
    paths: [
      { d: PATHS.lectorCore, delay: "0s" },
      { d: PATHS.pagosCore, delay: "0.35s" },
      { d: PATHS.coreAdministrador, delay: "1.65s" },
      { d: PATHS.coreResidente, delay: "1.95s" },
    ],
  },
];

function nodeById(id: NodeId) {
  return ALL_NODES.find((node) => node.id === id)!;
}

function ArchitectureNodeCard({ node, active }: { node: ArchitectureNode; active: boolean }) {
  const Icon = node.icon;

  return (
    <div
      className={`landing-architecture-node absolute z-20 flex w-[210px] items-center gap-3 rounded-2xl border bg-card/95 px-3.5 py-3 shadow-sm backdrop-blur ${node.position} ${
        active ? "is-active" : ""
      }`}
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
        <Icon className="h-4.5 w-4.5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <strong className="block text-[13px] font-semibold leading-tight text-foreground">{node.title}</strong>
        <small className="mt-1 block text-[10px] leading-tight text-muted-foreground">{node.subtitle}</small>
      </span>
      <span aria-hidden="true" className="landing-architecture-node-dot absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-primary" />
    </div>
  );
}

function CondoSyncCore({ stage, compact = false }: { stage: FlowStage; compact?: boolean }) {
  return (
    <div
      className={`landing-architecture-core relative z-20 overflow-hidden rounded-[1.75rem] border border-primary/25 bg-primary text-primary-foreground shadow-elegant ${
        compact ? "w-full p-5" : "absolute left-1/2 top-1/2 w-[300px] -translate-x-1/2 -translate-y-1/2 p-6"
      }`}
    >
      <div aria-hidden="true" className="landing-architecture-core-grid absolute inset-0" />
      <div className="relative">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-background shadow-sm">
            <CondoSyncLogo className="h-8 w-8" />
          </span>
          <span>
            <strong className="block text-base font-semibold">CondoSync</strong>
            <small className="block text-[11px] text-primary-foreground/70">Núcleo de operación</small>
          </span>
          <span className="landing-live-dot ml-auto h-2 w-2 rounded-full bg-emerald-300" aria-hidden="true" />
        </div>

        <div className="mt-5 rounded-2xl border border-primary-foreground/15 bg-background/10 p-3.5">
          <span className="landing-architecture-packet inline-flex rounded-full bg-background px-2.5 py-1 text-[10px] font-semibold text-primary shadow-sm">
            {stage.packet}
          </span>
          <p className="mt-2 text-sm font-medium leading-snug">{stage.coreStatus}</p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-[10px] text-primary-foreground/70">
          <span>Validar</span>
          <span>Calcular</span>
          <span>Conciliar</span>
          <span>Comunicar</span>
        </div>
      </div>
    </div>
  );
}

function MobileNode({ node }: { node: ArchitectureNode }) {
  const Icon = node.icon;

  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-primary/20 bg-card px-3 py-2.5 shadow-sm">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <strong className="block text-xs font-semibold leading-tight">{node.title}</strong>
        <small className="mt-0.5 block text-[10px] leading-tight text-muted-foreground">{node.subtitle}</small>
      </span>
    </div>
  );
}

export function ArchitectureFlow() {
  const rootRef = useRef<HTMLElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const stage = STAGES[activeIndex];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(media.matches);
    updatePreference();
    media.addEventListener("change", updatePreference);
    return () => media.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    const section = rootRef.current;
    if (!section) return;

    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.25 }
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || paused || reducedMotion) return;
    const timeout = window.setTimeout(() => {
      setActiveIndex((current) => (current + 1) % STAGES.length);
    }, 7200);
    return () => window.clearTimeout(timeout);
  }, [activeIndex, paused, reducedMotion, visible]);

  const activeNodes = useMemo(
    () => new Set<NodeId>([...stage.sources, ...stage.targets]),
    [stage]
  );

  return (
    <section ref={rootRef} id="ecosistema" className="reveal-on-scroll relative overflow-hidden py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-grid opacity-25 [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_76%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/8 blur-3xl" />

      <div className="relative mx-auto max-w-6xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-primary">Todo conectado</p>
          <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            La información se mueve. Tú mantienes el control.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
            Desde una planilla o un aviso bancario hasta el dashboard, el residente y cada canal de entrega.
          </p>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-2" aria-label="Recorridos del sistema">
          {STAGES.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={activeIndex === index}
              onClick={() => setActiveIndex(index)}
              className={`landing-architecture-tab relative overflow-hidden rounded-full border px-4 py-2 text-sm font-medium transition-all ${
                activeIndex === index
                  ? "is-active border-primary bg-primary text-primary-foreground shadow-sm"
                  : "border-border bg-background/75 text-muted-foreground hover:border-primary/30 hover:text-foreground"
              }`}
            >
              {item.tab}
              {activeIndex === index && !paused && !reducedMotion && (
                <span key={`${item.id}-${activeIndex}`} aria-hidden="true" className="landing-architecture-tab-progress absolute inset-x-0 bottom-0 h-0.5 bg-primary-foreground/65" />
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPaused((value) => !value)}
            aria-label={paused ? "Reanudar recorrido automático" : "Pausar recorrido automático"}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-background/75 px-3 py-2 text-sm font-medium text-muted-foreground transition hover:border-primary/30 hover:text-foreground"
          >
            {paused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
            <span className="hidden sm:inline">{paused ? "Reanudar" : "Pausar"}</span>
          </button>
        </div>

        <div className="landing-architecture-frame mt-10 overflow-hidden rounded-[2rem] border border-border bg-card/75 shadow-elegant backdrop-blur-xl">
          <div className="flex flex-col gap-4 border-b border-border bg-background/60 px-5 py-5 sm:px-7 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                0{activeIndex + 1}
              </span>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">{stage.eyebrow}</p>
                <h3 className="mt-1 text-lg font-semibold tracking-tight">{stage.title}</h3>
              </div>
            </div>
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground md:text-right">{stage.description}</p>
          </div>

          <div
            className="landing-architecture-canvas relative hidden h-[550px] overflow-hidden lg:block"
            role="img"
            aria-label={`${stage.eyebrow}. ${stage.description}`}
          >
            <div className="absolute left-[5%] top-6 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Entradas y señales
            </div>
            <div className="absolute right-[4.5%] top-3 w-[210px] text-right text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Personas y canales
            </div>

            <svg aria-hidden="true" className="absolute inset-0 z-10 h-full w-full" viewBox="0 0 1000 550" preserveAspectRatio="none">
              <defs>
                <filter id="architecture-glow" x="-100%" y="-100%" width="300%" height="300%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              {BASE_PATHS.map((path) => (
                <path key={path} d={path} className="landing-architecture-line" />
              ))}
              <g key={stage.id}>
                {stage.paths.map((path, index) => (
                  <g key={`${stage.id}-${index}`}>
                    <path d={path.d} className="landing-architecture-line landing-architecture-line-active" />
                    <circle r="4.5" className="landing-architecture-tracer" filter="url(#architecture-glow)">
                      <animateMotion dur="2.8s" begin={path.delay} repeatCount="indefinite" path={path.d} />
                    </circle>
                  </g>
                ))}
              </g>
            </svg>

            {INPUT_NODES.map((node) => (
              <ArchitectureNodeCard key={node.id} node={node} active={activeNodes.has(node.id)} />
            ))}
            {OUTPUT_NODES.map((node) => (
              <ArchitectureNodeCard key={node.id} node={node} active={activeNodes.has(node.id)} />
            ))}
            <CondoSyncCore stage={stage} />
          </div>

          <div className="p-5 sm:p-7 lg:hidden">
            <div key={`${stage.id}-mobile`} className="landing-architecture-mobile-flow">
              <p className="mb-3 text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">{stage.inputLabel}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {stage.sources.map((id) => (
                  <MobileNode key={id} node={nodeById(id)} />
                ))}
              </div>

              <div className="flex justify-center py-3 text-primary" aria-hidden="true">
                <ArrowDown className="h-5 w-5" />
              </div>
              <CondoSyncCore stage={stage} compact />
              <div className="flex justify-center py-3 text-primary" aria-hidden="true">
                <ArrowDown className="h-5 w-5" />
              </div>

              <p className="mb-3 text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">{stage.outputLabel}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {stage.targets.map((id) => (
                  <MobileNode key={id} node={nodeById(id)} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
