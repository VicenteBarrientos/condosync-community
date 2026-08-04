import {
  ArrowUpRight,
  CheckCircle2,
  CircleDollarSign,
  RefreshCw,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

/**
 * Pure-CSS SaaS dashboard mockup. No data, no dependencies.
 * Safe to drop into any project.
 */
export function DashboardMock() {
  return (
    <div className="landing-border-beam relative w-full rounded-2xl">
      <div className="landing-dashboard-window relative w-full overflow-hidden rounded-2xl border border-border bg-card shadow-elegant">
        <div aria-hidden="true" className="landing-dashboard-scan" />

        {/* window chrome */}
        <div className="relative z-10 flex items-center gap-1.5 border-b border-border bg-surface/70 px-4 py-3 backdrop-blur">
          <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/25" />
          <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/25" />
          <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/25" />
          <div className="ml-4 hidden rounded-md bg-background px-3 py-1 text-[11px] text-muted-foreground sm:block">
            app.condosync.cl / edificio-alameda
          </div>
          <div className="ml-auto inline-flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
            <RefreshCw className="landing-sync-icon h-3 w-3 text-primary" />
            <span className="hidden sm:inline">Sincronizado</span>
            <span className="landing-live-dot h-1.5 w-1.5 rounded-full bg-success" />
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-12 gap-0">
          {/* Sidebar */}
          <aside className="col-span-3 hidden border-r border-border bg-surface/40 p-4 md:block">
            <div className="mb-4 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Edificio</div>
            <div className="mb-6 rounded-lg bg-background p-2.5 text-xs font-medium shadow-sm">
              Edificio Alameda 1245
              <div className="mt-0.5 text-[10px] font-normal text-muted-foreground">48 unidades</div>
            </div>
            <nav className="space-y-1 text-xs">
              {[
                ["Resumen", true],
                ["Gastos comunes", false],
                ["Pagos", false],
                ["Residentes", false],
                ["Comunicados", false],
                ["Reportes", false],
              ].map(([label, active]) => (
                <div
                  key={label as string}
                  className={`relative overflow-hidden rounded-md px-2.5 py-1.5 transition-colors ${
                    active
                      ? "bg-primary/10 font-medium text-primary"
                      : "text-muted-foreground"
                  }`}
                >
                  {active && (
                    <span className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-primary" />
                  )}
                  {label as string}
                </div>
              ))}
            </nav>
          </aside>

          {/* Main */}
          <div className="col-span-12 p-4 md:col-span-9 md:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Período · Julio 2026</div>
                <h3 className="text-lg font-semibold">Estado financiero</h3>
              </div>
              <span className="landing-status-pill inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-1 text-[11px] font-medium text-success">
                <CheckCircle2 className="h-3 w-3" /> Conciliado
              </span>
            </div>

            {/* KPI cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { icon: CircleDollarSign, label: "Recaudado", value: "$12.480.500", delta: "+8,2%" },
                { icon: Wallet, label: "Por cobrar", value: "$1.920.000", delta: "-12%" },
                { icon: TrendingUp, label: "Cobranza", value: "94%", delta: "+3 pts" },
                { icon: Users, label: "Al día", value: "45/48", delta: "" },
              ].map((k, index) => (
                <div
                  key={k.label}
                  className="landing-kpi-card rounded-xl border border-border bg-card/90 p-3"
                  style={{ animationDelay: `${index * -1.4}s` }}
                >
                  <div className="flex items-center justify-between text-muted-foreground">
                    <k.icon className="h-3.5 w-3.5" />
                    {k.delta && <span className="text-[10px] font-medium text-success">{k.delta}</span>}
                  </div>
                  <div className="mt-2 text-base font-semibold tabular-nums">{k.value}</div>
                  <div className="text-[11px] text-muted-foreground">{k.label}</div>
                </div>
              ))}
            </div>

            {/* Chart */}
            <div className="relative mt-4 overflow-hidden rounded-xl border border-border bg-card p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-xs font-medium">Recaudación últimos 6 meses</div>
                <div className="inline-flex items-center gap-1 text-[11px] text-primary">
                  Ver detalle <ArrowUpRight className="h-3 w-3" />
                </div>
              </div>
              <div className="relative">
                <svg
                  aria-hidden="true"
                  className="landing-chart-line pointer-events-none absolute inset-x-0 top-0 z-10 h-24 w-full"
                  viewBox="0 0 600 100"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <linearGradient id="chart-line-gradient" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.15" />
                      <stop offset="50%" stopColor="var(--primary-soft)" stopOpacity="0.75" />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.9" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M18 74 C 74 72, 100 54, 126 58 S 202 64, 238 43 S 330 50, 360 31 S 450 42, 486 20 S 555 28, 582 10"
                    fill="none"
                    stroke="url(#chart-line-gradient)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                <div className="flex h-28 items-end gap-2">
                  {[45, 62, 55, 78, 70, 92].map((h, i) => (
                    <div key={i} className="flex-1 space-y-1">
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-primary to-primary-soft animate-bar"
                        style={{ height: `${h}%`, animationDelay: `${i * 90}ms` }}
                      />
                      <div className="text-center text-[9px] text-muted-foreground">
                        {["Feb", "Mar", "Abr", "May", "Jun", "Jul"][i]}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="mt-4 hidden overflow-hidden rounded-xl border border-border bg-card lg:block">
              <div className="grid grid-cols-5 border-b border-border bg-surface/50 px-4 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                <div>Unidad</div>
                <div>Residente</div>
                <div>Monto</div>
                <div>Vencimiento</div>
                <div className="text-right">Estado</div>
              </div>
              {[
                ["101", "M. González", "$185.400", "05 jul", "Pagado", "success"],
                ["204", "R. Fuenzalida", "$212.900", "05 jul", "Pagado", "success"],
                ["307", "C. Vera", "$198.200", "05 jul", "Pendiente", "warn"],
              ].map((r) => (
                <div
                  key={r[0]}
                  className="landing-table-row grid grid-cols-5 items-center px-4 py-2.5 text-xs transition-colors hover:bg-primary/[0.025]"
                >
                  <div className="font-medium">{r[0]}</div>
                  <div className="text-muted-foreground">{r[1]}</div>
                  <div className="tabular-nums">{r[2]}</div>
                  <div className="text-muted-foreground">{r[3]}</div>
                  <div className="text-right">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        r[5] === "success" ? "bg-success/15 text-success" : "bg-primary/10 text-primary"
                      }`}
                    >
                      {r[4]}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
