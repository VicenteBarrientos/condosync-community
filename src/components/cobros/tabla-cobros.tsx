"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ToggleEstadoCobro } from "@/components/cobros/toggle-estado-cobro";
import { BotonesAviso } from "@/components/cobros/botones-aviso";
import {
  SortableTh,
  compareNumber,
  compareText,
  useSortState,
  useSortedRows,
  type SortDir,
} from "@/components/ui/sortable";
import { formatCLP, formatFecha } from "@/lib/utils";

export type FilaCobro = {
  id: string;
  unidadId: string;
  numero: string;
  piso: number | null;
  residenteNombre: string | null;
  monto: number;
  desglose: string | null;
  estado: "PAGADO" | "PENDIENTE";
  moroso: boolean;
  tieneEmail: boolean;
  waLink: string | null;
  ultimoAviso: { canal: string; sentAt: Date | string } | null;
};

type SortKey = "unidad" | "residente" | "monto" | "estado" | "cobrar" | "avisar";

function estadoRank(f: FilaCobro): number {
  if (f.estado === "PAGADO") return 0;
  if (f.moroso) return 2;
  return 1;
}

function EstadoBadge({ estado, moroso }: { estado: "PAGADO" | "PENDIENTE"; moroso: boolean }) {
  if (estado === "PAGADO") return <Badge tono="verde">Pagado</Badge>;
  if (moroso) return <Badge tono="rojo">Moroso</Badge>;
  return <Badge tono="amarillo">Pendiente</Badge>;
}

function compareFilas(a: FilaCobro, b: FilaCobro, key: SortKey, dir: SortDir): number {
  switch (key) {
    case "unidad":
      return compareText(a.numero, b.numero, dir);
    case "residente":
      return compareText(a.residenteNombre ?? "zzz", b.residenteNombre ?? "zzz", dir);
    case "monto":
      return compareNumber(a.monto, b.monto, dir);
    case "estado":
      return compareNumber(estadoRank(a), estadoRank(b), dir) || compareText(a.numero, b.numero, "asc");
    case "cobrar":
      // Pagados primero o al revés: mismo ranking que estado invertido por acción
      return compareNumber(a.estado === "PAGADO" ? 1 : 0, b.estado === "PAGADO" ? 1 : 0, dir);
    case "avisar":
      return compareNumber(a.estado === "PENDIENTE" ? 0 : 1, b.estado === "PENDIENTE" ? 0 : 1, dir);
    default:
      return 0;
  }
}

/**
 * Tabla de cobros por unidad con encabezados clickeables y fila de totales.
 */
export function TablaCobros({
  filas,
  edificioId,
  gastoId,
  emailHabilitado,
  esDemo = false,
}: {
  filas: FilaCobro[];
  edificioId: string;
  gastoId: string;
  emailHabilitado: boolean;
  esDemo?: boolean;
}) {
  const { sort, toggle } = useSortState<SortKey>("unidad", "asc");
  const ordenadas = useSortedRows(filas, sort, compareFilas);

  const totalMonto = filas.reduce((s, f) => s + f.monto, 0);
  const pagados = filas.filter((f) => f.estado === "PAGADO").length;
  const pendientes = filas.filter((f) => f.estado === "PENDIENTE").length;
  const morosos = filas.filter((f) => f.moroso).length;
  const montoPagado = filas.filter((f) => f.estado === "PAGADO").reduce((s, f) => s + f.monto, 0);
  const montoPendiente = totalMonto - montoPagado;

  return (
    <div className="border-t border-gray-100">
      {/* Contadores */}
      <div className="grid grid-cols-2 gap-2 border-b border-gray-100 bg-gray-50/80 px-3 py-3 sm:grid-cols-4">
        <Contador label="Total unidades" value={filas.length} />
        <Contador label="Pagados" value={pagados} detail={formatCLP(montoPagado)} tone="green" />
        <Contador label="Pendientes" value={pendientes} detail={formatCLP(montoPendiente)} tone="amber" />
        <Contador label="Morosos" value={morosos} tone={morosos > 0 ? "red" : "green"} />
      </div>

      {/* Móvil: tarjetas (mismo orden) */}
      <div className="max-h-[30rem] space-y-3 overflow-y-auto p-3 sm:hidden">
        {ordenadas.map((f) => (
          <div key={f.id} className="rounded-lg border border-gray-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-gray-900">
                  <Link href={`/edificios/${edificioId}/unidades/${f.unidadId}`} className="hover:text-blue-600" prefetch={false}>
                    {f.numero}
                  </Link>
                  {f.piso != null && <span className="ml-2 text-xs text-gray-400">Piso {f.piso}</span>}
                  <a
                    href={`/edificios/${edificioId}/cobro/${gastoId}/exportar/pdf/${f.unidadId}`}
                    className="ml-2 text-xs font-medium text-blue-600 hover:underline"
                  >
                    PDF
                  </a>
                </p>
                <p className="text-sm text-gray-500">
                  {f.residenteNombre ?? <span className="italic text-gray-300">Sin residente</span>}
                </p>
              </div>
              <div className="text-right">
                <p className="font-bold text-gray-900">{formatCLP(f.monto)}</p>
                <div className="mt-1">
                  <EstadoBadge estado={f.estado} moroso={f.moroso} />
                </div>
              </div>
            </div>
            {f.desglose && <p className="mt-2 text-xs text-gray-400">{f.desglose}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
              <ToggleEstadoCobro cobroId={f.id} estado={f.estado} />
              {f.estado === "PENDIENTE" && (
                <BotonesAviso
                  cobroId={f.id}
                  whatsappLink={f.waLink}
                  tieneEmail={f.tieneEmail}
                  emailHabilitado={emailHabilitado}
                  esDemo={esDemo}
                />
              )}
            </div>
            {f.ultimoAviso && (
              <p className="mt-2 text-xs text-gray-400">
                Último aviso: {f.ultimoAviso.canal === "WHATSAPP" ? "WhatsApp" : "Email"} ·{" "}
                {formatFecha(f.ultimoAviso.sentAt)}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Desktop: tabla ordenable */}
      <div className="hidden max-h-[30rem] overflow-auto sm:block">
        <table className="min-w-[820px] w-full text-sm">
          <thead className="sticky top-0 z-10 border-b border-gray-100 bg-gray-50 text-left">
            <tr>
              <SortableTh label="Unidad" active={sort.key === "unidad"} dir={sort.dir} onClick={() => toggle("unidad")} />
              <SortableTh
                label="Residente"
                active={sort.key === "residente"}
                dir={sort.dir}
                onClick={() => toggle("residente")}
              />
              <SortableTh
                label="Monto"
                active={sort.key === "monto"}
                dir={sort.dir}
                onClick={() => toggle("monto")}
                align="right"
              />
              <SortableTh label="Estado" active={sort.key === "estado"} dir={sort.dir} onClick={() => toggle("estado")} />
              <SortableTh label="Cobrar" active={sort.key === "cobrar"} dir={sort.dir} onClick={() => toggle("cobrar")} />
              <SortableTh label="Avisar" active={sort.key === "avisar"} dir={sort.dir} onClick={() => toggle("avisar")} />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {ordenadas.map((f) => (
              <tr key={f.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">
                  <Link href={`/edificios/${edificioId}/unidades/${f.unidadId}`} className="hover:text-blue-600" prefetch={false}>
                    {f.numero}
                  </Link>
                  {f.piso != null && <span className="ml-2 text-xs text-gray-400">Piso {f.piso}</span>}
                  <a
                    href={`/edificios/${edificioId}/cobro/${gastoId}/exportar/pdf/${f.unidadId}`}
                    className="ml-2 text-xs font-medium text-blue-600 hover:underline"
                    title="Colilla PDF de esta unidad"
                  >
                    PDF
                  </a>
                </td>
                <td className="px-4 py-3 text-gray-700">
                  {f.residenteNombre ?? <span className="italic text-gray-300">Sin residente</span>}
                </td>
                <td className="px-4 py-3 text-right font-medium text-gray-900 tabular-nums">
                  {formatCLP(f.monto)}
                  {f.desglose && <p className="mt-0.5 text-xs font-normal text-gray-400">{f.desglose}</p>}
                </td>
                <td className="px-4 py-3">
                  <EstadoBadge estado={f.estado} moroso={f.moroso} />
                </td>
                <td className="px-4 py-3">
                  <ToggleEstadoCobro cobroId={f.id} estado={f.estado} />
                </td>
                <td className="px-4 py-3">
                  {f.estado === "PAGADO" ? (
                    <span className="text-xs text-gray-300">—</span>
                  ) : (
                    <div>
                      <BotonesAviso
                        cobroId={f.id}
                        whatsappLink={f.waLink}
                        tieneEmail={f.tieneEmail}
                        emailHabilitado={emailHabilitado}
                        esDemo={esDemo}
                      />
                      {f.ultimoAviso && (
                        <p className="mt-1 text-xs text-gray-400">
                          Último: {f.ultimoAviso.canal === "WHATSAPP" ? "WhatsApp" : "Email"} ·{" "}
                          {formatFecha(f.ultimoAviso.sentAt)}
                        </p>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="sticky bottom-0 border-t border-gray-200 bg-gray-50 text-sm font-semibold text-gray-900">
            <tr>
              <td className="px-4 py-3" colSpan={2}>
                Totales · {pagados} pag. · {pendientes} pend. · {morosos} mor.
              </td>
              <td className="px-4 py-3 text-right tabular-nums">{formatCLP(totalMonto)}</td>
              <td className="px-4 py-3" colSpan={3} />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function Contador({
  label,
  value,
  detail,
  tone = "gray",
}: {
  label: string;
  value: number;
  detail?: string;
  tone?: "gray" | "green" | "amber" | "red";
}) {
  const toneClass = {
    gray: "border-gray-200 bg-white text-gray-900",
    green: "border-emerald-200 bg-emerald-50 text-emerald-900",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    red: "border-red-200 bg-red-50 text-red-900",
  }[tone];

  return (
    <div className={`rounded-lg border px-3 py-2 ${toneClass}`}>
      <p className="text-[11px] font-medium opacity-70">{label}</p>
      <p className="mt-0.5 text-lg font-bold tabular-nums">{value}</p>
      {detail && <p className="text-[11px] opacity-70 tabular-nums">{detail}</p>}
    </div>
  );
}
