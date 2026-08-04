"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  SortableTh,
  compareNumber,
  compareText,
  useSortState,
  useSortedRows,
  type SortDir,
} from "@/components/ui/sortable";
import { formatCLP, telefonoParaWhatsApp } from "@/lib/utils";
import { EliminarUnidadButton } from "./eliminar-unidad-button";
import { ImportarExcel } from "./importar-excel";
import { UnidadForm, type UnidadPlana } from "./unidad-form";
import { BotonesAviso } from "@/components/cobros/botones-aviso";

export type FilaMaestraUnidad = UnidadPlana & {
  deudaTotal: number;
  ultimoCobro: {
    id: string;
    gastoId: string;
    mesLabel: string;
    monto: number;
    estado: "PAGADO" | "PENDIENTE";
    moroso: boolean;
  } | null;
};

type SortKey = "unidad" | "residente" | "deuda" | "ultimoMonto" | "estado" | "telefono" | "email";
type FiltroEstado = "TODOS" | "CON_DEUDA" | "MOROSOS" | "AL_DIA" | "SIN_CONTACTO";

function estadoRank(fila: FilaMaestraUnidad): number {
  if (fila.ultimoCobro?.moroso) return 3;
  if (fila.ultimoCobro?.estado === "PENDIENTE") return 2;
  if (fila.ultimoCobro?.estado === "PAGADO") return 1;
  return 0;
}

function compareFilas(a: FilaMaestraUnidad, b: FilaMaestraUnidad, key: SortKey, dir: SortDir): number {
  switch (key) {
    case "unidad": return compareText(a.numero, b.numero, dir);
    case "residente": return compareText(a.residente?.nombre ?? "zzz", b.residente?.nombre ?? "zzz", dir);
    case "deuda": return compareNumber(a.deudaTotal, b.deudaTotal, dir) || compareText(a.numero, b.numero, "asc");
    case "ultimoMonto": return compareNumber(a.ultimoCobro?.monto, b.ultimoCobro?.monto, dir);
    case "estado": return compareNumber(estadoRank(a), estadoRank(b), dir) || compareText(a.numero, b.numero, "asc");
    case "telefono": return compareText(a.residente?.telefono ?? "", b.residente?.telefono ?? "", dir);
    case "email": return compareText(a.residente?.email ?? "", b.residente?.email ?? "", dir);
  }
}

function EstadoUltimoCobro({ fila }: { fila: FilaMaestraUnidad }) {
  if (!fila.ultimoCobro) return <Badge tono="gris">Sin cobro</Badge>;
  if (fila.ultimoCobro.estado === "PAGADO") return <Badge tono="verde">Pagado</Badge>;
  if (fila.ultimoCobro.moroso) return <Badge tono="rojo">Moroso</Badge>;
  return <Badge tono="amarillo">Pendiente</Badge>;
}

export function TablaMaestraUnidades({
  condominioId,
  unidades,
  emailHabilitado,
  esDemo = false,
}: {
  condominioId: string;
  unidades: FilaMaestraUnidad[];
  emailHabilitado: boolean;
  esDemo?: boolean;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<FiltroEstado>("TODOS");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mostrarHerramientas, setMostrarHerramientas] = useState(false);
  const [seleccionadas, setSeleccionadas] = useState<Set<string>>(() => new Set());
  const [colaWhatsApp, setColaWhatsApp] = useState<string[]>([]);
  const [feedbackMasivo, setFeedbackMasivo] = useState<string | null>(null);
  const [columnasCompactas, setColumnasCompactas] = useState(false);
  const { sort, toggle } = useSortState<SortKey>("deuda", "desc");

  const filtradas = useMemo(() => {
    const termino = busqueda.trim().toLocaleLowerCase("es");
    return unidades.filter((u) => {
      const coincide = !termino || [u.numero, u.residente?.nombre, u.residente?.email, u.residente?.telefono]
        .some((valor) => valor?.toLocaleLowerCase("es").includes(termino));
      if (!coincide) return false;
      if (filtro === "CON_DEUDA") return u.deudaTotal > 0;
      if (filtro === "MOROSOS") return Boolean(u.ultimoCobro?.moroso);
      if (filtro === "AL_DIA") return u.deudaTotal === 0;
      if (filtro === "SIN_CONTACTO") return !u.residente?.email && !u.residente?.telefono;
      return true;
    });
  }, [busqueda, filtro, unidades]);
  const ordenadas = useSortedRows(filtradas, sort, compareFilas);

  const cerrar = useCallback(() => {
    setAdding(false);
    setEditingId(null);
  }, []);

  const deudaTotal = unidades.reduce((sum, u) => sum + u.deudaTotal, 0);
  const conDeuda = unidades.filter((u) => u.deudaTotal > 0).length;
  const morosos = unidades.filter((u) => u.ultimoCobro?.moroso).length;
  const sinContacto = unidades.filter((u) => !u.residente?.email && !u.residente?.telefono).length;
  const filasSeleccionadas = unidades.filter((u) => seleccionadas.has(u.id));
  const emailsSeleccionados = filasSeleccionadas.flatMap((u) => u.residente?.email ? [u.residente.email] : []);
  const whatsappSeleccionados = filasSeleccionadas.filter((u) => telefonoParaWhatsApp(u.residente?.telefono));
  const todasVisiblesSeleccionadas = ordenadas.length > 0 && ordenadas.every((u) => seleccionadas.has(u.id));

  function alternarSeleccion(unidadId: string) {
    setFeedbackMasivo(null);
    setSeleccionadas((actuales) => {
      const siguientes = new Set(actuales);
      if (siguientes.has(unidadId)) siguientes.delete(unidadId);
      else siguientes.add(unidadId);
      return siguientes;
    });
  }

  function alternarTodasVisibles() {
    setFeedbackMasivo(null);
    setSeleccionadas((actuales) => {
      const siguientes = new Set(actuales);
      if (todasVisiblesSeleccionadas) ordenadas.forEach((u) => siguientes.delete(u.id));
      else ordenadas.forEach((u) => siguientes.add(u.id));
      return siguientes;
    });
  }

  function prepararEmailMasivo() {
    if (esDemo) {
      setFeedbackMasivo("Los envíos externos están desactivados en modo demo.");
      return;
    }
    if (emailsSeleccionados.length === 0) {
      setFeedbackMasivo("Las unidades seleccionadas no tienen emails registrados.");
      return;
    }
    const asunto = encodeURIComponent("Mensaje de la administración");
    const bcc = encodeURIComponent(emailsSeleccionados.join(","));
    window.location.href = `mailto:?bcc=${bcc}&subject=${asunto}`;
    setFeedbackMasivo(`Se preparó un email para ${emailsSeleccionados.length} destinatario${emailsSeleccionados.length !== 1 ? "s" : ""}.`);
  }

  function abrirWhatsApp(unidadId: string, colaRestante: string[]) {
    const unidad = unidades.find((u) => u.id === unidadId);
    const numero = telefonoParaWhatsApp(unidad?.residente?.telefono);
    if (!unidad || !numero) return;
    const nombre = unidad.residente?.nombre ?? `unidad ${unidad.numero}`;
    const deuda = unidad.deudaTotal > 0 ? ` Su deuda vigente es ${formatCLP(unidad.deudaTotal)}.` : "";
    const mensaje = encodeURIComponent(`Hola ${nombre}, te contactamos desde la administración del condominio.${deuda}`);
    window.open(`https://wa.me/${numero}?text=${mensaje}`, "_blank", "noopener,noreferrer");
    setColaWhatsApp(colaRestante);
  }

  function iniciarWhatsAppMasivo() {
    if (esDemo) {
      setFeedbackMasivo("Los envíos externos están desactivados en modo demo.");
      return;
    }
    if (whatsappSeleccionados.length === 0) {
      setFeedbackMasivo("Las unidades seleccionadas no tienen teléfonos aptos para WhatsApp.");
      return;
    }
    const ids = whatsappSeleccionados.map((u) => u.id);
    abrirWhatsApp(ids[0], ids.slice(1));
    setFeedbackMasivo("WhatsApp requiere confirmar cada chat. Continúa con el botón “Abrir siguiente”.");
  }

  function abrirSiguienteWhatsApp() {
    if (colaWhatsApp.length === 0) return;
    abrirWhatsApp(colaWhatsApp[0], colaWhatsApp.slice(1));
  }

  return (
    <section aria-labelledby="tabla-maestra-heading" className="overflow-hidden rounded-xl border border-blue-200 bg-white shadow-sm ring-1 ring-blue-50">
      <div className="border-b border-gray-100 bg-gradient-to-r from-blue-50 via-white to-white px-4 py-4 lg:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Vista principal</p>
            <h2 id="tabla-maestra-heading" className="mt-1 text-xl font-bold text-gray-950">Personas, contacto y deuda</h2>
            <p className="mt-1 text-sm text-gray-500">Una sola tabla para operar el edificio. Por defecto muestra primero la mayor deuda vigente.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setMostrarHerramientas((v) => !v)}>
              Herramientas
            </Button>
            <Button size="sm" onClick={() => { setEditingId(null); setAdding(true); }}>
              + Agregar unidad
            </Button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Resumen label="Deuda vigente" value={formatCLP(deudaTotal)} tone={deudaTotal > 0 ? "red" : "green"} />
          <Resumen label="Unidades con deuda" value={`${conDeuda} de ${unidades.length}`} tone={conDeuda > 0 ? "amber" : "green"} />
          <Resumen label="Morosos último gasto" value={String(morosos)} tone={morosos > 0 ? "red" : "green"} />
          <Resumen label="Sin email ni teléfono" value={String(sinContacto)} tone={sinContacto > 0 ? "amber" : "green"} />
        </div>

        <div className="mt-4 flex flex-col gap-2 md:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">Buscar en la tabla</span>
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400" aria-hidden>⌕</span>
            <input
              type="search"
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder="Buscar unidad, persona, teléfono o email…"
              className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <select
            value={filtro}
            onChange={(event) => setFiltro(event.target.value as FiltroEstado)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700"
            aria-label="Filtrar unidades"
          >
            <option value="TODOS">Todas las unidades</option>
            <option value="CON_DEUDA">Con deuda</option>
            <option value="MOROSOS">Morosas</option>
            <option value="AL_DIA">Al día</option>
            <option value="SIN_CONTACTO">Sin datos de contacto</option>
          </select>
          <button
            type="button"
            onClick={() => setColumnasCompactas((valor) => !valor)}
            aria-pressed={columnasCompactas}
            className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition ${columnasCompactas ? "border-blue-300 bg-blue-50 text-blue-800" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}
            title="Reducir anchos y espacios de la tabla"
          >
            <ColumnsIcon className="h-4 w-4" />
            {columnasCompactas ? "Ampliar columnas" : "Compactar columnas"}
          </button>
        </div>
      </div>

      {(mostrarHerramientas || adding) && (
        <div className="space-y-4 border-b border-gray-100 bg-gray-50/70 p-4">
          {mostrarHerramientas && <ImportarExcel condominioId={condominioId} />}
          {adding && <UnidadForm condominioId={condominioId} onDone={cerrar} onCancel={cerrar} />}
        </div>
      )}

      {errorMsg && <p className="m-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">{errorMsg}</p>}

      {unidades.length === 0 && !adding ? (
        <div className="p-4">
          <EmptyState icon="🚪" title="Aún no hay unidades" description="Agrega la primera unidad y los datos de su residente." action={<Button size="sm" onClick={() => setAdding(true)}>+ Agregar primera unidad</Button>} />
        </div>
      ) : (
        <>
        {seleccionadas.size > 0 && (
          <div className="flex flex-col gap-3 border-b border-blue-200 bg-blue-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-blue-950">{seleccionadas.size} unidad{seleccionadas.size !== 1 ? "es" : ""} seleccionada{seleccionadas.size !== 1 ? "s" : ""}</p>
              <p className="text-xs text-blue-700">{emailsSeleccionados.length} con email · {whatsappSeleccionados.length} con WhatsApp</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={prepararEmailMasivo} disabled={esDemo || emailsSeleccionados.length === 0}>
                <MailIcon className="h-4 w-4" /> Email ({emailsSeleccionados.length})
              </Button>
              <Button size="sm" onClick={iniciarWhatsAppMasivo} disabled={esDemo || whatsappSeleccionados.length === 0}>
                <WhatsAppIcon className="h-4 w-4" /> WhatsApp ({whatsappSeleccionados.length})
              </Button>
              {colaWhatsApp.length > 0 && (
                <Button size="sm" variant="secondary" onClick={abrirSiguienteWhatsApp}>
                  Abrir siguiente ({colaWhatsApp.length})
                </Button>
              )}
              <button type="button" onClick={() => { setSeleccionadas(new Set()); setColaWhatsApp([]); setFeedbackMasivo(null); }} className="px-2 py-1 text-xs font-medium text-blue-700 hover:text-blue-950">
                Limpiar
              </button>
            </div>
            {feedbackMasivo && <p className="text-xs text-blue-800 sm:basis-full" aria-live="polite">{feedbackMasivo}</p>}
          </div>
        )}

        <div className="max-h-[38rem] overflow-auto">
          <table className={`w-full text-xs transition-[min-width] ${columnasCompactas ? "min-w-[990px]" : "min-w-[1220px] sm:text-sm"}`}>
            <thead className="sticky top-0 z-10 border-b border-gray-200 bg-gray-50 text-left shadow-[0_1px_0_rgba(0,0,0,0.04)]">
              <tr>
                <th className={`sticky left-0 z-30 bg-gray-50 text-center ${columnasCompactas ? "w-9 min-w-9 px-2 py-2" : "w-11 min-w-11 px-3 py-3"}`}>
                  <input type="checkbox" checked={todasVisiblesSeleccionadas} onChange={alternarTodasVisibles} aria-label="Seleccionar todas las unidades visibles" className="h-4 w-4 rounded border-gray-300 text-blue-600" />
                </th>
                <SortableTh label="Unidad" active={sort.key === "unidad"} dir={sort.dir} onClick={() => toggle("unidad")} className={`sticky z-20 bg-gray-50 ${columnasCompactas ? "left-9 w-[90px] min-w-[90px] px-2 py-2" : "left-11 w-[120px] min-w-[120px]"}`} />
                <SortableTh label="Residente" active={sort.key === "residente"} dir={sort.dir} onClick={() => toggle("residente")} className={`sticky z-20 border-r border-gray-200 bg-gray-50 shadow-[4px_0_8px_-6px_rgba(0,0,0,0.3)] ${columnasCompactas ? "left-[126px] w-[150px] min-w-[150px] px-2 py-2" : "left-[164px] w-[190px] min-w-[190px]"}`} />
                <SortableTh label="Deuda total" active={sort.key === "deuda"} dir={sort.dir} onClick={() => toggle("deuda")} align="right" />
                <SortableTh label="Último gasto" active={sort.key === "ultimoMonto"} dir={sort.dir} onClick={() => toggle("ultimoMonto")} align="right" />
                <SortableTh label="Estado último" active={sort.key === "estado"} dir={sort.dir} onClick={() => toggle("estado")} />
                <SortableTh label="Teléfono" active={sort.key === "telefono"} dir={sort.dir} onClick={() => toggle("telefono")} />
                <SortableTh label="Email" active={sort.key === "email"} dir={sort.dir} onClick={() => toggle("email")} />
                <th className={`sticky right-0 z-20 border-l border-gray-200 bg-gray-50 text-right font-medium text-gray-500 shadow-[-4px_0_8px_-6px_rgba(0,0,0,0.3)] ${columnasCompactas ? "w-[180px] min-w-[180px] px-2 py-2" : "w-[200px] min-w-[200px] px-3 py-3"}`}>Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {ordenadas.map((u) => editingId === u.id ? (
                <tr key={u.id} className="bg-blue-50/40">
                  <td colSpan={9} className="p-3"><UnidadForm condominioId={condominioId} unidad={u} onDone={cerrar} onCancel={cerrar} /></td>
                </tr>
              ) : (
                <tr key={u.id} className={`group hover:bg-blue-50/40 ${seleccionadas.has(u.id) ? "bg-blue-50/60" : ""}`}>
                  <td className={`sticky left-0 z-[6] text-center ${columnasCompactas ? "w-9 min-w-9 px-2 py-2" : "w-11 min-w-11 px-3 py-3"} ${seleccionadas.has(u.id) ? "bg-blue-50" : "bg-white group-hover:bg-blue-50"}`}>
                    <input type="checkbox" checked={seleccionadas.has(u.id)} onChange={() => alternarSeleccion(u.id)} aria-label={`Seleccionar unidad ${u.numero}`} className="h-4 w-4 rounded border-gray-300 text-blue-600" />
                  </td>
                  <td className={`sticky z-[5] font-semibold text-gray-900 ${columnasCompactas ? "left-9 w-[90px] min-w-[90px] px-2 py-2" : "left-11 w-[120px] min-w-[120px] px-4 py-3"} ${seleccionadas.has(u.id) ? "bg-blue-50" : "bg-white group-hover:bg-blue-50"}`}>
                    <Link href={`/edificios/${condominioId}/unidades/${u.id}`} className="hover:text-blue-700">{u.numero}</Link>
                    {u.piso != null && <span className="ml-2 text-xs font-normal text-gray-400">Piso {u.piso}</span>}
                  </td>
                  <td className={`sticky z-[5] border-r border-gray-100 text-gray-700 shadow-[4px_0_8px_-6px_rgba(0,0,0,0.3)] ${columnasCompactas ? "left-[126px] w-[150px] min-w-[150px] px-2 py-2" : "left-[164px] w-[190px] min-w-[190px] px-4 py-3"} ${seleccionadas.has(u.id) ? "bg-blue-50" : "bg-white group-hover:bg-blue-50"}`}>
                    {u.residente ? (
                      <Link
                        href={`/edificios/${condominioId}/unidades/${u.id}`}
                        prefetch={false}
                        className="font-medium text-gray-800 underline-offset-4 transition hover:text-blue-700 hover:underline"
                        title={`Ver estado de cuenta de ${u.residente.nombre}`}
                      >
                        {u.residente.nombre}
                      </Link>
                    ) : (
                      <span className="italic text-gray-400">Sin residente</span>
                    )}
                  </td>
                  <td className={`${columnasCompactas ? "px-2 py-2" : "px-4 py-3"} text-right font-bold tabular-nums ${u.deudaTotal > 0 ? "text-red-700" : "text-emerald-700"}`}>{formatCLP(u.deudaTotal)}</td>
                  <td className={`${columnasCompactas ? "px-2 py-2" : "px-4 py-3"} text-right tabular-nums text-gray-700`}>
                    {u.ultimoCobro ? <><span className="font-medium">{formatCLP(u.ultimoCobro.monto)}</span><span className="ml-2 text-xs text-gray-400">{u.ultimoCobro.mesLabel}</span></> : "—"}
                  </td>
                  <td className={columnasCompactas ? "px-2 py-2" : "px-4 py-3"}><EstadoUltimoCobro fila={u} /></td>
                  <td className={`${columnasCompactas ? "px-2 py-2" : "px-4 py-3"} text-gray-600`}>{u.residente?.telefono ?? <span className="text-gray-300">Agregar</span>}</td>
                  <td className={`${columnasCompactas ? "max-w-44 px-2 py-2" : "max-w-56 px-4 py-3"} truncate text-gray-600`} title={u.residente?.email ?? undefined}>{u.residente?.email ?? <span className="text-gray-300">Agregar</span>}</td>
                  <td className={`sticky right-0 z-[5] border-l border-gray-100 bg-white shadow-[-4px_0_8px_-6px_rgba(0,0,0,0.3)] group-hover:bg-blue-50 ${columnasCompactas ? "w-[180px] min-w-[180px] px-1 py-1.5" : "w-[200px] min-w-[200px] px-2 py-3"}`}>
                    <div className="flex items-center justify-end gap-1">
                      {telefonoParaWhatsApp(u.residente?.telefono) && !esDemo ? (
                        <ActionIcon href={`https://wa.me/${telefonoParaWhatsApp(u.residente?.telefono)}`} label={`WhatsApp de ${u.residente?.nombre ?? u.numero}`} external tone="green"><WhatsAppIcon /></ActionIcon>
                      ) : <button type="button" onClick={() => setEditingId(u.id)} className="rounded-md p-2 text-gray-300 hover:bg-gray-100" title="Agregar teléfono" aria-label="Agregar teléfono"><WhatsAppIcon /></button>}
                      {u.residente?.email ? (
                        u.ultimoCobro ? (
                          <BotonesAviso
                            cobroId={u.ultimoCobro.id}
                            whatsappLink={null}
                            tieneEmail
                            emailHabilitado={emailHabilitado}
                            soloEmail
                            esDemo={esDemo}
                          />
                        ) : !esDemo ? (
                          <ActionIcon href={`mailto:${u.residente.email}`} label={`Email de ${u.residente.nombre}`} tone="blue"><MailIcon /></ActionIcon>
                        ) : (
                          <span className="cursor-not-allowed rounded-md p-2 text-gray-300" title="Envíos desactivados en modo demo"><MailIcon /></span>
                        )
                      ) : <button type="button" onClick={() => setEditingId(u.id)} className="rounded-md p-2 text-gray-300 hover:bg-gray-100" title="Agregar email" aria-label="Agregar email"><MailIcon /></button>}
                      {u.ultimoCobro && <ActionIcon href={`/edificios/${condominioId}/cobro/${u.ultimoCobro.gastoId}/exportar/pdf/${u.id}`} label="Descargar última colilla"><PdfIcon /></ActionIcon>}
                      <button type="button" onClick={() => { setAdding(false); setEditingId(u.id); }} className="rounded-md p-2 text-blue-700 hover:bg-blue-50" title="Editar unidad y residente" aria-label="Editar unidad y residente"><EditIcon /></button>
                      <EliminarUnidadButton unidadId={u.id} unidadNumero={u.numero} onError={setErrorMsg} iconOnly />
                    </div>
                  </td>
                </tr>
              ))}
              {ordenadas.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-gray-500">No hay resultados para esta búsqueda o filtro.</td></tr>}
            </tbody>
            <tfoot className="sticky bottom-0 border-t border-gray-200 bg-gray-50 font-semibold text-gray-800">
              <tr><td className="px-3 py-3" /><td colSpan={2} className="px-4 py-3">{ordenadas.length} de {unidades.length} unidades visibles</td><td className="px-4 py-3 text-right tabular-nums">{formatCLP(ordenadas.reduce((sum, u) => sum + u.deudaTotal, 0))}</td><td colSpan={5} /></tr>
            </tfoot>
          </table>
        </div>
        </>
      )}
    </section>
  );
}

function Resumen({ label, value, tone }: { label: string; value: string; tone: "green" | "amber" | "red" }) {
  const colors = { green: "border-emerald-200 bg-emerald-50 text-emerald-900", amber: "border-amber-200 bg-amber-50 text-amber-900", red: "border-red-200 bg-red-50 text-red-900" }[tone];
  return <div className={`rounded-lg border px-3 py-2 ${colors}`}><p className="text-[11px] font-medium opacity-70">{label}</p><p className="mt-0.5 text-lg font-bold tabular-nums">{value}</p></div>;
}

function ActionIcon({ href, label, children, external = false, tone = "gray" }: { href: string; label: string; children: React.ReactNode; external?: boolean; tone?: "gray" | "green" | "blue" }) {
  const toneClass = { gray: "text-gray-500 hover:bg-gray-100 hover:text-gray-800", green: "text-emerald-600 hover:bg-emerald-50 hover:text-emerald-800", blue: "text-blue-600 hover:bg-blue-50 hover:text-blue-800" }[tone];
  return <a href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined} className={`inline-flex rounded-md p-2 transition ${toneClass}`} title={label} aria-label={label}>{children}</a>;
}

type IconProps = { className?: string };
function Icon({ className = "h-4 w-4", children }: IconProps & { children: React.ReactNode }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>{children}</svg>;
}
function WhatsAppIcon(props: IconProps) { return <Icon {...props}><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5Z" /><path d="M9 8.5c.4 2.4 2.1 4.1 4.5 4.5l1-1c.3-.3.7-.4 1.1-.2l1.4.6" /></Icon>; }
function MailIcon(props: IconProps) { return <Icon {...props}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></Icon>; }
function PdfIcon(props: IconProps) { return <Icon {...props}><path d="M6 2h8l4 4v16H6z" /><path d="M14 2v5h5M9 15h6M9 18h4" /></Icon>; }
function EditIcon(props: IconProps) { return <Icon {...props}><path d="m4 20 4-.8L19 8.2 15.8 5 4.8 16zM14.5 6.3l3.2 3.2" /></Icon>; }
function ColumnsIcon(props: IconProps) { return <Icon {...props}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M9 5v14M15 5v14M6 9h1M11 9h1M17 9h1" /></Icon>; }
