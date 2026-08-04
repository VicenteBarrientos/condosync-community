"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { formatCLP, nombreMes, nombreMesCorto, cn } from "@/lib/utils";
import {
  type DashboardEdificioPayload,
  type PeriodKey,
  metricsPorMes,
  deudoresVigentes,
  fondoReservaRecaudado,
  aggregateCategories,
  DASH_COLORS,
  CATEGORY_COLORS,
} from "@/lib/dashboard-metrics";

type Props = {
  data: DashboardEdificioPayload;
};

export function DashboardEdificio({ data }: Props) {
  const allMetrics = useMemo(() => metricsPorMes(data.gastosCom), [data.gastosCom]);
  const allKeys = useMemo(() => allMetrics.map((m) => m.key), [allMetrics]);

  // Por defecto: últimos 12 períodos (o todos si hay menos).
  const defaultKeys = useMemo(() => {
    if (allKeys.length <= 12) return new Set(allKeys);
    return new Set(allKeys.slice(-12));
  }, [allKeys]);

  const [selectedKeys, setSelectedKeys] = useState<Set<PeriodKey>>(defaultKeys);
  const [focusKey, setFocusKey] = useState<PeriodKey | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; lines: string[] } | null>(null);

  const effectiveKeys = useMemo(
    () => (focusKey ? new Set<PeriodKey>([focusKey]) : selectedKeys),
    [focusKey, selectedKeys]
  );

  const filtered = useMemo(
    () => allMetrics.filter((m) => effectiveKeys.has(m.key)),
    [allMetrics, effectiveKeys]
  );

  const { deudores, deudaTotal, ultimo } = useMemo(
    () => deudoresVigentes(data.gastosCom, data.unidades),
    [data.gastosCom, data.unidades]
  );

  const fondo = useMemo(() => fondoReservaRecaudado(data.gastosCom), [data.gastosCom]);
  const categorias = useMemo(() => aggregateCategories(filtered), [filtered]);

  const totalFiltrado = filtered.reduce((s, m) => s + m.total, 0);
  const recaudadoFiltrado = filtered.reduce((s, m) => s + m.recaudado, 0);
  const pctFiltrado = totalFiltrado > 0 ? Math.round((recaudadoFiltrado / totalFiltrado) * 100) : 0;
  const maxBar = Math.max(1, ...filtered.map((m) => m.total));

  const ultimoMetric = ultimo
    ? allMetrics.find((m) => m.id === ultimo.id) ?? null
    : null;

  function toggleKey(key: PeriodKey) {
    setFocusKey(null);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        if (next.size > 1) next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function selectAll() {
    setFocusKey(null);
    setSelectedKeys(new Set(allKeys));
  }

  function selectLast6() {
    setFocusKey(null);
    setSelectedKeys(new Set(allKeys.slice(-6)));
  }

  if (data.gastosCom.length === 0) {
    return (
      <EmptyState
        icon="📊"
        title="Dashboard listo cuando haya cobros"
        description={
          data.unidades.length === 0
            ? "Agrega unidades y crea el primer gasto común para ver recaudación, morosidad y composición de gastos."
            : "Crea el gasto común del mes y aquí verás KPIs, gráficos y unidades con saldo en un solo lugar."
        }
        action={
          data.unidades.length > 0 ? (
            <Link href={`/edificios/${data.id}/cobro/nuevo`} className={buttonVariants()}>
              Crear gasto común
            </Link>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* KPIs: deuda vigente como métrica principal, el resto secundario */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi
          label="Deuda vigente"
          value={deudaTotal > 0 ? formatCLP(deudaTotal) : "Al día ✓"}
          hint={
            deudores.length > 0
              ? `${deudores.length} unidad${deudores.length !== 1 ? "es" : ""} con saldo`
              : "Según último mes emitido"
          }
          tone={deudaTotal > 0 ? "danger" : "success"}
          hero
        />
        <Kpi
          label="Cobranza (filtro)"
          value={`${pctFiltrado}%`}
          hint={`${formatCLP(recaudadoFiltrado)} de ${formatCLP(totalFiltrado)}`}
          tone={pctFiltrado >= 90 ? "success" : pctFiltrado >= 70 ? "neutral" : "warn"}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-1">
          <Kpi
            label="Último período"
            value={ultimoMetric ? `${nombreMesCorto(ultimoMetric.mes)} ${ultimoMetric.anio}` : "—"}
            hint={
              ultimoMetric
                ? `${ultimoMetric.pagadosCount}/${ultimoMetric.cobrosCount} pagados · ${ultimoMetric.pct}%`
                : "Sin gastos"
            }
            tone="neutral"
            compact
          />
          <Kpi
            label="Fondo de reserva"
            value={formatCLP(fondo)}
            hint="Recaudado histórico"
            tone="neutral"
            compact
          />
        </div>
      </div>

      {/* Unidades con saldo: acción prioritaria, justo después de los KPIs */}
      {deudores.length > 0 && (
        <Card className="border-red-100">
          <CardBody className="p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Unidades con saldo</h3>
                <p className="text-xs text-gray-400">Deuda vigente (último mes + arrastre)</p>
              </div>
              <span className="text-lg font-bold tabular-nums text-red-600">{formatCLP(deudaTotal)}</span>
            </div>
            <div className="max-h-72 space-y-0.5 overflow-y-auto">
              {deudores.map((d) => (
                <Link
                  key={d.unidadId}
                  href={`/edificios/${data.id}/unidades/${d.unidadId}`}
                  className="flex items-center justify-between rounded-lg px-2.5 py-2 transition hover:bg-gray-50"
                  prefetch={false}
                >
                  <span className="min-w-0 text-sm text-gray-700">
                    <span className="font-medium text-gray-900">{d.numero}</span>
                    {d.residente && (
                      <span className="ml-2 truncate text-gray-400">{d.residente}</span>
                    )}
                    {d.moroso && (
                      <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700">
                        moroso
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-gray-900">
                    {formatCLP(d.monto)}
                  </span>
                </Link>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      {/* Slicer de período */}
      <Card>
        <CardBody className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Período</h3>
              <p className="text-xs text-gray-400">
                Filtra gráficos y composición. Clic en una barra para enfocar un mes.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={selectAll} className={chipClass(false)}>
                Todos
              </button>
              <button type="button" onClick={selectLast6} className={chipClass(false)}>
                Últimos 6
              </button>
              {focusKey && (
                <button
                  type="button"
                  onClick={() => setFocusKey(null)}
                  className={chipClass(true)}
                >
                  Quitar enfoque
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {allMetrics.map((m) => {
              const active = effectiveKeys.has(m.key);
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => toggleKey(m.key)}
                  className={chipClass(active)}
                  aria-pressed={active}
                >
                  {nombreMesCorto(m.mes)} {String(m.anio).slice(2)}
                </button>
              );
            })}
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        {/* Barras recaudación */}
        <Card className="lg:col-span-3">
          <CardBody className="p-4 sm:p-5">
            <div className="mb-4 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Recaudación por mes</h3>
                <p className="text-xs text-gray-400">
                  Azul = recaudado · gris = total del período
                </p>
              </div>
              <div className="flex items-center gap-3 text-[10px] text-gray-400">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-sm" style={{ background: DASH_COLORS.blue }} />
                  Pagado
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "#bfdbfe" }} />
                  Emitido
                </span>
              </div>
            </div>

            {filtered.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-400">Selecciona al menos un mes.</p>
            ) : (
              <div className="relative">
                <div className="flex h-52 items-end gap-0.5 sm:gap-1">
                  {filtered.map((m) => {
                    const hTotal = Math.max(4, Math.round((m.total / maxBar) * 100));
                    const hRec = m.total > 0 ? Math.round((m.recaudado / m.total) * hTotal) : 0;
                    const focused = focusKey === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        className={cn(
                          "group relative flex min-w-0 flex-1 flex-col items-center justify-end outline-none",
                          focused && "z-10"
                        )}
                        style={{ height: "100%" }}
                        onClick={() => setFocusKey((k) => (k === m.key ? null : m.key))}
                        onMouseEnter={(e) => {
                          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          setTooltip({
                            x: rect.left + rect.width / 2,
                            y: rect.top,
                            lines: [
                              `${nombreMes(m.mes)} ${m.anio}`,
                              `Recaudado ${formatCLP(m.recaudado)}`,
                              `Total ${formatCLP(m.total)} (${m.pct}%)`,
                              `${m.pagadosCount}/${m.cobrosCount} unidades`,
                            ],
                          });
                        }}
                        onMouseLeave={() => setTooltip(null)}
                        onFocus={(e) => {
                          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          setTooltip({
                            x: rect.left + rect.width / 2,
                            y: rect.top,
                            lines: [
                              `${nombreMes(m.mes)} ${m.anio}`,
                              `Recaudado ${formatCLP(m.recaudado)}`,
                              `Total ${formatCLP(m.total)} (${m.pct}%)`,
                            ],
                          });
                        }}
                        onBlur={() => setTooltip(null)}
                        aria-label={`${nombreMes(m.mes)} ${m.anio}: ${m.pct}% recaudado`}
                      >
                        <div
                          className={cn(
                            "relative w-full max-w-[28px] overflow-hidden rounded-t-md transition",
                            focused ? "ring-2 ring-blue-500 ring-offset-1" : "group-hover:opacity-90"
                          )}
                          style={{ height: `${hTotal}%`, background: "#dbeafe" }}
                        >
                          <div
                            className="absolute bottom-0 left-0 right-0 rounded-t-md"
                            style={{
                              height: `${hTotal > 0 ? (hRec / hTotal) * 100 : 0}%`,
                              background: DASH_COLORS.blue,
                            }}
                          />
                        </div>
                        <span className="mt-1.5 max-w-full truncate text-[10px] text-gray-500">
                          {nombreMesCorto(m.mes)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {tooltip && (
                  <div
                    role="tooltip"
                    className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-left text-xs shadow-lg"
                    style={{ left: tooltip.x, top: tooltip.y - 8 }}
                  >
                    {tooltip.lines.map((line, i) => (
                      <p key={i} className={i === 0 ? "font-semibold text-gray-900" : "text-gray-600"}>
                        {line}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {focusKey && (
              <div className="mt-3 flex items-center justify-between rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
                <span>
                  Enfoque:{" "}
                  <strong>
                    {nombreMes(filtered[0]?.mes ?? 0)} {filtered[0]?.anio}
                  </strong>
                </span>
                <Link
                  href={`/edificios/${data.id}/cobro/${filtered[0]?.id}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  Ver cobro →
                </Link>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Composición por categoría */}
        <Card className="lg:col-span-2">
          <CardBody className="p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-gray-900">Composición de gastos</h3>
            <p className="mb-4 text-xs text-gray-400">Partidas del período filtrado</p>
            {categorias.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-400">Sin partidas en el filtro.</p>
            ) : (
              <div className="space-y-3">
                <CategoryBars items={categorias} />
                <ul className="space-y-1.5">
                  {categorias.map((c) => {
                    const sum = categorias.reduce((s, x) => s + x.monto, 0);
                    const pct = sum > 0 ? Math.round((c.monto / sum) * 100) : 0;
                    return (
                      <li key={c.categoria} className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-2 text-gray-700">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-sm"
                            style={{ background: CATEGORY_COLORS[c.categoria] ?? DASH_COLORS.gray }}
                          />
                          {c.label}
                        </span>
                        <span className="tabular-nums text-gray-600">
                          {formatCLP(c.monto)} <span className="text-gray-400">({pct}%)</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Historial de cobros */}
      {deudores.length === 0 && (
        <p className="rounded-2xl border border-green-100 bg-green-50 py-3 text-center text-sm text-green-700">
          Todas las unidades están al día. 🎉
        </p>
      )}
      <div className="grid gap-4">
        <Card>
          <CardBody className="p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Historial de cobros</h3>
                <p className="text-xs text-gray-400">{data.unidades.length} unidades · clic para gestionar</p>
              </div>
              <Link
                href={`/edificios/${data.id}/cobro/nuevo`}
                className={cn(buttonVariants({ size: "sm" }), "shrink-0")}
              >
                + Gasto
              </Link>
            </div>
            <div className="max-h-72 space-y-1 overflow-y-auto">
              {[...allMetrics].reverse().map((m) => (
                <Link
                  key={m.id}
                  href={`/edificios/${data.id}/cobro/${m.id}`}
                  className="flex items-center gap-3 rounded-lg px-2.5 py-2 transition hover:bg-gray-50"
                  prefetch={false}
                >
                  <span className="w-16 shrink-0 text-xs font-medium text-gray-700">
                    {nombreMesCorto(m.mes)} {String(m.anio).slice(2)}
                  </span>
                  <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full"
                      style={{
                        width: `${m.pct}%`,
                        background: m.pct >= 100 ? DASH_COLORS.green : DASH_COLORS.blue,
                      }}
                    />
                  </div>
                  <span
                    className={cn(
                      "w-10 shrink-0 text-right text-xs font-medium tabular-nums",
                      m.pct >= 100 ? "text-green-600" : m.pct >= 70 ? "text-gray-600" : "text-amber-600"
                    )}
                  >
                    {m.pct}%
                  </span>
                </Link>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>

      <p className="text-center text-[11px] text-gray-400">
        {data.unidades.length} unidad{data.unidades.length !== 1 ? "es" : ""} · {allMetrics.length} mes
        {allMetrics.length !== 1 ? "es" : ""} · {data.comunicadosCount} comunicado
        {data.comunicadosCount !== 1 ? "s" : ""}
      </p>
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  tone,
  hero,
  compact,
}: {
  label: string;
  value: string;
  hint: string;
  tone: "success" | "danger" | "warn" | "neutral";
  hero?: boolean;
  compact?: boolean;
}) {
  const valueClass =
    tone === "success"
      ? "text-green-600"
      : tone === "danger"
        ? "text-red-600"
        : tone === "warn"
          ? "text-amber-600"
          : "text-gray-900";

  return (
    <Card
      className={cn(
        hero && tone === "danger" && "border-red-200 bg-red-50/40",
        hero && tone === "success" && "border-green-200 bg-green-50/40"
      )}
    >
      <CardBody className={compact ? "p-3" : "p-4"}>
        <p className={cn("text-gray-400", compact ? "text-[11px]" : "text-xs")}>{label}</p>
        <p
          className={cn(
            "mt-1 font-bold tabular-nums",
            hero ? "text-2xl sm:text-3xl" : compact ? "text-base" : "text-lg sm:text-xl",
            valueClass
          )}
        >
          {value}
        </p>
        <p className={cn("mt-0.5 text-gray-400", compact ? "text-[10px]" : "text-xs")}>{hint}</p>
      </CardBody>
    </Card>
  );
}

function chipClass(active: boolean) {
  return cn(
    "rounded-full px-2.5 py-1 text-xs font-medium transition",
    active
      ? "bg-blue-600 text-white shadow-sm"
      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
  );
}

function CategoryBars({
  items,
}: {
  items: { categoria: string; label: string; monto: number }[];
}) {
  const total = items.reduce((s, i) => s + i.monto, 0) || 1;
  return (
    <div className="flex h-6 w-full overflow-hidden rounded-md bg-gray-100">
      {items.map((c) => (
        <div
          key={c.categoria}
          title={`${c.label}: ${formatCLP(c.monto)}`}
          style={{
            width: `${(c.monto / total) * 100}%`,
            background: CATEGORY_COLORS[c.categoria] ?? DASH_COLORS.gray,
            minWidth: c.monto > 0 ? 2 : 0,
          }}
        />
      ))}
    </div>
  );
}
