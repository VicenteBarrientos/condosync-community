"use client";

import { useRef, useState, useEffect } from "react";
import { useActionState } from "react";
import { interpretarExcelConIA, confirmarImportacionIA } from "@/lib/actions/ia-import";
import { initialIAInterpretarState, initialIAConfirmarState } from "@/lib/actions/types";
import type { PropuestaImportacion } from "@/lib/ia-import";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCLP, cn } from "@/lib/utils";
import {
  actualizarPartidaEnPeriodo,
  actualizarUnidadEnPropuesta,
  actualizarEsquemaEnPropuesta,
  actualizarCoeficienteEnEsquema,
} from "@/lib/importer-state";
import { construirSeleccionInicial } from "@/lib/importer-selection";
import { validarPeriodosImportacion } from "@/lib/ia-import-periodos";

export function ImportarConIA({ condominioId }: { condominioId: string }) {
  const [interpretarState, interpretarAction, interpretando] = useActionState(interpretarExcelConIA, initialIAInterpretarState);
  const [confirmarState, confirmarAction, confirmando] = useActionState(confirmarImportacionIA, initialIAConfirmarState);
  const [arrastrando, setArrastrando] = useState(false);
  const [propuestaEditada, setPropuestaEditada] = useState<PropuestaImportacion | null>(null);
  const [seleccionUnidades, setSeleccionUnidades] = useState<Set<number>>(new Set());
  const [seleccionPeriodos, setSeleccionPeriodos] = useState<Set<number>>(new Set());
  const [loadingStep, setLoadingStep] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!interpretando) {
      const id = requestAnimationFrame(() => setLoadingStep(0));
      return () => cancelAnimationFrame(id);
    }
    const interval = setInterval(() => {
      setLoadingStep((prev) => (prev < 4 ? prev + 1 : prev));
    }, 6500);
    return () => clearInterval(interval);
  }, [interpretando]);

  // Modern React pattern: Adjust state when interpreting state changes during render
  const [prevPropuestaJson, setPrevPropuestaJson] = useState<string | null>(null);
  if (interpretarState.propuestaJson && interpretarState.propuestaJson !== prevPropuestaJson) {
    const propuestaParseada = JSON.parse(interpretarState.propuestaJson) as PropuestaImportacion;
    setPropuestaEditada(propuestaParseada);
    setSeleccionUnidades(construirSeleccionInicial(propuestaParseada).unidades);
    setSeleccionPeriodos(construirSeleccionInicial(propuestaParseada).periodos);
    setPrevPropuestaJson(interpretarState.propuestaJson);
  }

  const propuesta: PropuestaImportacion | null = propuestaEditada ?? (interpretarState.propuestaJson ? JSON.parse(interpretarState.propuestaJson) : null);
  const propuestaAplicada = propuesta
    ? {
        ...propuesta,
        unidades: propuesta.unidades.filter((_, index) => seleccionUnidades.has(index)),
        periodos: propuesta.periodos.filter((_, index) => seleccionPeriodos.has(index)),
      }
    : null;

  function dispararConArchivo(file: File) {
    if (!inputRef.current || !formRef.current) return;
    const dt = new DataTransfer();
    dt.items.add(file);
    inputRef.current.files = dt.files;
    formRef.current.requestSubmit();
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setArrastrando(false);
    const file = e.dataTransfer.files[0];
    if (file) dispararConArchivo(file);
  }

  // Ya se confirmó: mostrar resumen final y terminar (sin volver a mostrar la vista previa).
  if (confirmarState.ok) {
    return (
      <Card className="border-green-200 bg-green-50/20">
        <CardBody>
          <div className="flex items-center gap-2 text-green-700">
            <span className="text-xl">✓</span>
            <h3 className="text-base font-semibold">¡Importación exitosa!</h3>
          </div>
          <p className="mt-2 text-sm text-gray-600">
            Se han guardado todos los datos en la base de datos de CondoSync.
          </p>
          <ul className="mt-3 list-disc pl-5 text-xs text-gray-500 space-y-1">
            {confirmarState.unidadesCreadas && confirmarState.unidadesCreadas > 0 ? (
              <li>{confirmarState.unidadesCreadas} nuevas unidades creadas</li>
            ) : null}
            {confirmarState.unidadesActualizadas && confirmarState.unidadesActualizadas > 0 ? (
              <li>{confirmarState.unidadesActualizadas} unidades actualizadas</li>
            ) : null}
            {confirmarState.esquemaCreado && <li>Coeficientes de copropiedad calculados automáticamente</li>}
            {confirmarState.gastoCreado && (
              <li>{confirmarState.gastosCreados ?? 1} gasto(s) común(es) creado(s) con las partidas detectadas</li>
            )}
          </ul>
          {confirmarState.advertencias && confirmarState.advertencias.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm text-amber-700 font-medium">
                {confirmarState.advertencias.length} advertencia(s) - revisar
              </summary>
              <ul className="mt-1 list-disc pl-5 text-xs text-gray-500">
                {confirmarState.advertencias.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </details>
          )}
          <p className="mt-3 text-xs text-gray-400">Recarga la página para ver todo actualizado en las secciones de arriba.</p>
        </CardBody>
      </Card>
    );
  }

  if (propuesta) {
    const validacion = propuestaAplicada
      ? validarPeriodosImportacion(propuestaAplicada)
      : { periodos: [], advertencias: [], erroresBloqueantes: [], correcciones: [], confianzaCalculada: 100 };

    const periodos = validacion.periodos;
    const errores = validacion.erroresBloqueantes;
    const advertencias = [...validacion.advertencias, ...validacion.correcciones];
    const confianzaCalculada = Math.min(propuesta.confianza ?? 0, validacion.confianzaCalculada);

    const unidadesIncluidas = seleccionUnidades.size;
    const periodosIncluidos = seleccionPeriodos.size;
    const seleccionDemasiadoVacia = unidadesIncluidas === 0 || periodosIncluidos === 0;
    const totalPartidas = periodos.reduce((s, p) => s + p.partidas.reduce((sub, part) => sub + part.monto, 0), 0);
    const puedeConfirmar = errores.length === 0 && !seleccionDemasiadoVacia;

    return (
      <Card>
        <CardBody>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold text-gray-900">Vista previa de la importación</h3>
            <Badge tono={confianzaCalculada >= 70 ? "verde" : confianzaCalculada >= 40 ? "amarillo" : "rojo"}>
              Confianza {Math.round(confianzaCalculada)}%
            </Badge>
          </div>

          {((propuesta.advertencias?.length ?? 0) > 0 || interpretarState.error || errores.length > 0 || advertencias.length > 0 || seleccionDemasiadoVacia) && (
            <div className={cn(
              "mb-4 rounded-lg px-3 py-2 text-xs",
              interpretarState.error || errores.length > 0 ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"
            )}>
              {interpretarState.error || errores.length > 0 ? (
                <p className="font-medium">No se pudo validar la propuesta:</p>
              ) : (
                <p className="font-medium">Advertencias:</p>
              )}
              <ul className="mt-1 list-disc pl-4 space-y-0.5">
                {interpretarState.error ? <li>{interpretarState.error}</li> : null}
                {seleccionDemasiadoVacia ? <li>Has dejado sin incluir unidades o periodos. Selecciona al menos una unidad y un periodo para continuar.</li> : null}
                {errores.map((err, i) => <li key={`error-${i}`}>{err}</li>)}
                {advertencias.map((warning, i) => <li key={`warning-${i}`}>{warning}</li>)}
                {propuesta.advertencias?.map((a, i) => <li key={`prop-${i}`}>{a}</li>)}
              </ul>
            </div>
          )}

          <div className="mb-4 max-h-72 overflow-y-auto rounded-lg border border-gray-200">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-gray-50 text-xs uppercase text-gray-400">
                <tr>
                  <th className="px-3 py-2 w-12 text-center">Incluir</th>
                  <th className="px-3 py-2 w-28">Unidad</th>
                  <th className="px-3 py-2 w-20">Piso</th>
                  <th className="px-3 py-2 min-w-[180px]">Residente</th>
                  <th className="px-3 py-2 w-36">Teléfono</th>
                  <th className="px-3 py-2 w-48">Mail</th>
                  <th className="px-3 py-2 w-32 text-right">Coef. / Monto</th>
                  <th className="px-3 py-2 w-28">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {propuesta.unidades.map((u, i) => (
                  <tr key={i}>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={seleccionUnidades.has(i)}
                        onChange={() => setSeleccionUnidades((prev) => {
                          const next = new Set(prev);
                          if (next.has(i)) next.delete(i); else next.add(i);
                          return next;
                        })}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-1">
                        <input
                          className="w-16 rounded border border-gray-200 px-1.5 py-1 text-sm font-semibold text-gray-800 focus:border-blue-500 text-center shrink-0"
                          value={u.numero}
                          onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarUnidadEnPropuesta(prev, i, { numero: e.target.value }) : prev)}
                        />
                        {u.procedencia && (
                          <span
                            className="inline-flex cursor-help items-center justify-center rounded bg-gray-50 border border-gray-200 px-1 py-0.5 text-[10px] font-medium text-gray-400 select-none hover:bg-gray-100 hover:text-gray-600 shrink-0"
                            title={`Origen en el Excel: Hoja "${u.procedencia.hoja}", Fila ${u.procedencia.fila}, Columna ${u.procedencia.columna}`}
                          >
                            📍 {u.procedencia.hoja ? `${u.procedencia.hoja}:` : ""}{u.procedencia.fila}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        className="w-14 rounded border border-gray-200 px-1 py-1 text-sm focus:border-blue-500 text-center"
                        type="number"
                        value={u.piso ?? ""}
                        placeholder="—"
                        onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarUnidadEnPropuesta(prev, i, { piso: e.target.value === "" ? null : Number(e.target.value) }) : prev)}
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        className="w-full rounded border border-gray-200 px-2 py-1 text-sm focus:border-blue-500"
                        value={u.residenteNombre ?? ""}
                        placeholder="Nombre de residente"
                        onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarUnidadEnPropuesta(prev, i, { residenteNombre: e.target.value }) : prev)}
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        className="w-full rounded border border-gray-200 px-2 py-1 text-sm focus:border-blue-500"
                        value={u.residenteTelefono ?? ""}
                        placeholder="—"
                        onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarUnidadEnPropuesta(prev, i, { residenteTelefono: e.target.value }) : prev)}
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        className="w-full rounded border border-gray-200 px-2 py-1 text-sm focus:border-blue-500"
                        value={u.residenteEmail ?? ""}
                        placeholder="—"
                        onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarUnidadEnPropuesta(prev, i, { residenteEmail: e.target.value }) : prev)}
                      />
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      {propuesta.esquemas && propuesta.esquemas.length > 0 ? (
                        <span className="text-xs text-gray-400" title="Este condominio tiene varios esquemas de reparto: el coeficiente se edita en la sección 'Esquemas de reparto' de más abajo.">
                          Ver esquemas ↓
                        </span>
                      ) : (
                        <div className="flex justify-end">
                          <input
                            className="w-24 rounded border border-gray-200 px-2 py-1 text-sm text-right focus:border-blue-500 font-medium"
                            type="number"
                            value={u.coeficientePct ?? ""}
                            onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarUnidadEnPropuesta(prev, i, { coeficientePct: e.target.value === "" ? null : Number(e.target.value) }) : prev)}
                          />
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-1.5">
                      <select
                        className="w-full rounded border border-gray-200 px-2 py-1 text-sm bg-white focus:border-blue-500"
                        value={u.estadoPago ?? ""}
                        onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarUnidadEnPropuesta(prev, i, { estadoPago: e.target.value === "" ? null : (e.target.value as "PAGADO" | "PENDIENTE") }) : prev)}
                      >
                        <option value="">—</option>
                        <option value="PAGADO">Pagado</option>
                        <option value="PENDIENTE">Pendiente</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {propuesta.esquemas && propuesta.esquemas.length > 0 && (
            <div className="mb-4 rounded-lg border border-gray-200 p-3 bg-white">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-gray-400">
                Esquemas de reparto ({propuesta.esquemas.length})
              </p>
              <p className="mb-3 text-xs text-gray-500">
                Este condominio agrupa varias unidades con coeficientes distintos (ej. varios edificios). Cada esquema debe sumar 100% por separado.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {propuesta.esquemas.map((esquema, esquemaIndex) => {
                  const suma = esquema.coeficientes.reduce((s, c) => s + (Number.isFinite(c.pct) ? c.pct : 0), 0);
                  const sumaOk = Math.abs(suma - 100) <= 0.5;
                  return (
                    <div key={esquemaIndex} className="rounded-lg border border-gray-200 bg-gray-50/50 p-3">
                      <div className="mb-2 flex items-center justify-between gap-2 border-b border-gray-100 pb-2">
                        <input
                          className="min-w-0 flex-1 rounded border border-gray-200 px-1.5 py-1 text-xs font-semibold text-gray-800 focus:border-blue-500"
                          value={esquema.nombre}
                          onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarEsquemaEnPropuesta(prev, esquemaIndex, { nombre: e.target.value }) : prev)}
                        />
                        <label className="flex shrink-0 items-center gap-1 text-[11px] text-gray-500">
                          <input
                            type="checkbox"
                            checked={esquema.esDefault}
                            onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarEsquemaEnPropuesta(prev, esquemaIndex, { esDefault: e.target.checked }) : prev)}
                          />
                          Por defecto
                        </label>
                      </div>
                      <div className="max-h-40 space-y-1 overflow-y-auto">
                        {esquema.coeficientes.map((c, coefIndex) => (
                          <div key={coefIndex} className="flex items-center gap-1.5">
                            <span className="min-w-0 flex-1 truncate text-xs text-gray-600">{c.unidadNumero}</span>
                            <input
                              className="w-16 rounded border border-gray-200 px-1.5 py-0.5 text-right text-xs focus:border-blue-500"
                              type="number"
                              value={c.pct}
                              onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarCoeficienteEnEsquema(prev, esquemaIndex, coefIndex, e.target.value === "" ? 0 : Number(e.target.value)) : prev)}
                            />
                          </div>
                        ))}
                      </div>
                      <p className={cn("mt-2 text-right text-xs font-semibold", sumaOk ? "text-green-600" : "text-red-600")}>
                        Suma: {suma.toFixed(2).replace(".", ",")}%
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Resumen de importación</p>
            <div className="grid gap-3 text-sm text-gray-700 sm:grid-cols-3">
              <div>
                <p className="text-xs text-gray-400">Unidades incluidas</p>
                <p className="text-lg font-semibold text-gray-900">{Array.from(seleccionUnidades).filter((index) => index >= 0).length}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400">Periodos incluidos</p>
                <p className="text-lg font-semibold text-gray-900">{Array.from(seleccionPeriodos).filter((index) => index >= 0).length}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400">Monto total estimado</p>
                <p className="text-lg font-semibold text-gray-900">{formatCLP(totalPartidas)}</p>
              </div>
            </div>
          </div>

          {periodos.length > 0 && (
            <div className="mb-4 rounded-lg border border-gray-200 p-3 bg-white">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                Periodos que se importarán ({periodos.length})
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {periodos.map((periodo, periodoIndex) => (
                  <div key={`${periodo.anio}-${periodo.mes}`} className="rounded-lg border border-gray-200 bg-gray-50/50 p-3 flex flex-col justify-between">
                    <div>
                      <div className="mb-2.5 flex items-center justify-between border-b border-gray-100 pb-2">
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={seleccionPeriodos.has(periodoIndex)}
                            onChange={() => setSeleccionPeriodos((prev) => {
                              const next = new Set(prev);
                              if (next.has(periodoIndex)) next.delete(periodoIndex); else next.add(periodoIndex);
                              return next;
                            })}
                            className="rounded text-blue-600 focus:ring-blue-500"
                          />
                          Incluir periodo
                        </label>
                        <div className="flex items-center gap-1 text-xs">
                          <span className="text-gray-400">Mes:</span>
                          <input
                            className="w-10 rounded border border-gray-200 px-1 py-0.5 text-center text-sm font-semibold focus:border-blue-500"
                            type="number"
                            value={periodo.mes}
                            onChange={(e) => setPropuestaEditada((prev) => prev ? ({ ...prev, periodos: prev.periodos.map((p, idx) => idx === periodoIndex ? { ...p, mes: Number(e.target.value) } : p) }) : prev)}
                          />
                          <span className="text-gray-400 ml-1">Año:</span>
                          <input
                            className="w-16 rounded border border-gray-200 px-1 py-0.5 text-center text-sm font-semibold focus:border-blue-500"
                            type="number"
                            value={periodo.anio}
                            onChange={(e) => setPropuestaEditada((prev) => prev ? ({ ...prev, periodos: prev.periodos.map((p, idx) => idx === periodoIndex ? { ...p, anio: Number(e.target.value) } : p) }) : prev)}
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        {periodo.partidas.map((partida, partidaIndex) => (
                          <div key={`${periodo.mes}-${partidaIndex}`} className="flex items-center gap-1.5">
                            <input
                              className="flex-1 min-w-0 rounded border border-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700 focus:border-blue-500"
                              value={partida.descripcion}
                              onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarPartidaEnPeriodo(prev, periodoIndex, partidaIndex, { descripcion: e.target.value }) : prev)}
                            />
                            <input
                              className="w-20 rounded border border-gray-200 px-2 py-0.5 text-right text-xs focus:border-blue-500 font-medium"
                              type="number"
                              value={partida.monto}
                              onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarPartidaEnPeriodo(prev, periodoIndex, partidaIndex, { monto: Number(e.target.value) }) : prev)}
                            />
                            {propuesta.esquemas && propuesta.esquemas.length > 0 && (
                              <select
                                className="w-28 shrink-0 rounded border border-gray-200 px-1 py-0.5 text-[10px] bg-white focus:border-blue-500"
                                value={partida.esquema ?? ""}
                                onChange={(e) => setPropuestaEditada((prev) => prev ? actualizarPartidaEnPeriodo(prev, periodoIndex, partidaIndex, { esquema: e.target.value || null }) : prev)}
                              >
                                <option value="">Por defecto</option>
                                {propuesta.esquemas.map((esq) => (
                                  <option key={esq.nombre} value={esq.nombre}>{esq.nombre}</option>
                                ))}
                              </select>
                            )}
                            {partida.procedencia && (
                              <span
                                className="inline-flex cursor-help items-center justify-center rounded bg-gray-100 border border-gray-200 px-1 py-0.5 text-[9px] font-medium text-gray-400 select-none hover:bg-gray-200 hover:text-gray-600 shrink-0"
                                title={`Origen en el Excel: Hoja "${partida.procedencia.hoja}", Fila ${partida.procedencia.fila}, Columna ${partida.procedencia.columna}`}
                              >
                                📍 {partida.procedencia.hoja ? `${partida.procedencia.hoja}:` : ""}{partida.procedencia.fila}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (propuesta) {
                  const inicial = construirSeleccionInicial(propuesta);
                  setSeleccionUnidades(inicial.unidades);
                  setSeleccionPeriodos(inicial.periodos);
                }
              }}
              className="text-sm text-gray-500 hover:text-gray-700"
            >
              Restablecer selección
            </button>
            <form action={confirmarAction} className="inline">
              <input type="hidden" name="condominioId" value={condominioId} />
              <input type="hidden" name="propuestaJson" value={propuestaAplicada ? JSON.stringify(propuestaAplicada) : ""} />
              <input type="hidden" name="revisionConfirmada" value="1" />
              <Button type="submit" disabled={confirmando || !puedeConfirmar}>
                {confirmando ? "Importando…" : "Confirmar e importar"}
              </Button>
            </form>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="text-sm text-gray-400 hover:text-gray-600"
            >
              Cancelar
            </button>
          </div>
          {confirmarState.error && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{confirmarState.error}</p>
          )}
        </CardBody>
      </Card>
    );
  }

  return (
    <Card className="border-dashed border-blue-300 bg-blue-50/40">
      <CardBody>
        <form ref={formRef} action={interpretarAction}>
          <input type="hidden" name="condominioId" value={condominioId} />
          <input
            ref={inputRef}
            type="file"
            name="archivo"
            accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) formRef.current?.requestSubmit();
            }}
          />
          <div
            onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={onDrop}
            onClick={() => !interpretando && inputRef.current?.click()}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition",
              arrastrando ? "border-blue-500 bg-blue-100" : "border-blue-200 hover:border-blue-400"
            )}
          >
            {interpretando ? (
              <div className="flex flex-col items-center py-4">
                <div className="relative flex h-14 w-14 items-center justify-center">
                  <div className="absolute inset-0 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600"></div>
                  <div className="h-7 w-7 animate-pulse rounded-full bg-blue-500/20 flex items-center justify-center text-blue-600 font-bold text-xs select-none">
                    🤖
                  </div>
                </div>
                <h4 className="mt-4 text-sm font-semibold text-gray-800">Analizando planilla con Inteligencia Artificial</h4>
                <p className="mt-1 text-xs text-gray-500 max-w-sm">
                  Clasificando hojas, extrayendo residentes, deduciendo coeficientes y cuadrando totales.
                </p>
                <div className="mt-5 space-y-2 text-left w-60">
                  <StepRow label="Clasificando hojas del libro" active={loadingStep === 0} done={loadingStep > 0} />
                  <StepRow label="Extrayendo residentes y depto" active={loadingStep === 1} done={loadingStep > 1} />
                  <StepRow label="Mapeando egresos por periodo" active={loadingStep === 2} done={loadingStep > 2} />
                  <StepRow label="Cuadrando totales declarados" active={loadingStep === 3} done={loadingStep > 3} />
                  <StepRow label="Generando propuesta final" active={loadingStep === 4} done={loadingStep > 4} />
                </div>
              </div>
            ) : (
              <>
                <p className="text-3xl">Excel</p>
                <p className="mt-2 text-sm font-medium text-gray-700">Arrastra tu Excel real aquí (o haz clic)</p>
                <p className="mt-1 text-xs text-gray-400">
                  Cualquier formato o desorden; la IA identifica unidades, residentes, coeficientes y gastos.
                </p>
              </>
            )}
          </div>
        </form>
        {interpretarState.error && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" aria-live="polite">
            {interpretarState.error}
          </p>
        )}
      </CardBody>
    </Card>
  );
}

function StepRow({ label, active, done }: { label: string; active: boolean; done: boolean }) {
  return (
    <div className={cn(
      "flex items-center gap-2.5 text-xs transition-opacity duration-300",
      active ? "text-blue-600 font-medium opacity-100" : done ? "text-emerald-600 opacity-80" : "text-gray-400 opacity-50"
    )}>
      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
        {done ? (
          <span className="text-emerald-500 font-bold">✓</span>
        ) : active ? (
          <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-ping" />
        ) : (
          <span className="h-1 w-1 rounded-full bg-gray-300" />
        )}
      </span>
      <span>{label}</span>
    </div>
  );
}
