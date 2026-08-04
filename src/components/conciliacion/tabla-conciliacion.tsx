"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { conciliarCobroAccion, type PropuestaConciliacion } from "@/lib/actions/conciliacion";
import { formatCLP } from "@/lib/utils";

interface TablaConciliacionProps {
  propuestasIniciales: PropuestaConciliacion[];
  todosCobrosPendientes: {
    id: string;
    monto: number;
    unidadNumero: string;
    residenteNombre: string;
  }[];
}

export function TablaConciliacion({
  propuestasIniciales,
  todosCobrosPendientes
}: TablaConciliacionProps) {
  const [propuestas, setPropuestas] = useState<PropuestaConciliacion[]>(propuestasIniciales);
  const [loadingIds, setLoadingIds] = useState<Record<string, boolean>>({});
  const [selectedCobros, setSelectedCobros] = useState<Record<string, string>>({}); // txn.id -> cobroId
  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);

  const handleConciliar = async (txnId: string, reference: string) => {
    // Determinar qué cobro conciliar (el sugerido o el seleccionado manualmente)
    const manualCobroId = selectedCobros[txnId];
    const propuesta = propuestas.find(p => p.transaction.id === txnId);

    const cobroId = manualCobroId || propuesta?.cobroSugerido?.id;
    if (!cobroId) {
      setMensaje({ tipo: "error", texto: "Debes seleccionar un cobro para conciliar." });
      return;
    }

    setLoadingIds(prev => ({ ...prev, [txnId]: true }));
    setMensaje(null);

    try {
      const res = await conciliarCobroAccion(cobroId, txnId, propuesta?.transaction.senderName);
      if (res.ok) {
        setMensaje({
          tipo: "exito",
          texto: `Pago conciliado con éxito para la transferencia referencia ${reference}.`
        });
        // Eliminar propuesta de la lista
        setPropuestas(prev => prev.filter(p => p.transaction.id !== txnId));
      } else {
        setMensaje({ tipo: "error", texto: res.error || "Ocurrió un error al conciliar el pago." });
      }
    } catch (error) {
      const texto = error instanceof Error ? error.message : "Error de red al procesar la solicitud.";
      setMensaje({ tipo: "error", texto });
    } finally {
      setLoadingIds(prev => ({ ...prev, [txnId]: false }));
    }
  };

  const getTonoScore = (score: number) => {
    if (score >= 100) return "verde";
    if (score >= 70) return "amarillo";
    return "azul";
  };

  const getLabelScore = (score: number) => {
    if (score >= 100) return "Coincidencia Perfecta (Monto + Unidad + Nombre)";
    if (score >= 80) return "Coincidencia Alta (Monto + Unidad)";
    if (score >= 70) return "Coincidencia Media (Monto + Nombre)";
    if (score >= 50) return "Coincidencia de Monto";
    return "Sin sugerencia";
  };

  if (propuestas.length === 0) {
    return (
      <Card>
        <CardBody className="py-12 text-center">
          <p className="text-4xl">🏦</p>
          <h3 className="mt-4 text-lg font-bold text-gray-900">¡Todo al día!</h3>
          <p className="mt-2 text-sm text-gray-500 max-w-md mx-auto">
            No encontramos transferencias nuevas en LedgerMail pendientes de conciliación para este edificio.
          </p>
        </CardBody>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {mensaje && (
        <div
          className={`p-4 rounded-lg text-sm font-medium ${
            mensaje.tipo === "exito" ? "bg-green-550 border border-green-200 text-green-800 bg-green-50" : "bg-red-50 border border-red-200 text-red-800"
          }`}
        >
          {mensaje.texto}
        </div>
      )}

      <div className="space-y-4">
        {propuestas.map(({ transaction: txn, cobroSugerido, scoreMatch }) => {
          const manualCobroId = selectedCobros[txn.id] || "";

          // Buscar información del cobro que se muestra (el sugerido o el seleccionado manual)
          let cobroMostrado = cobroSugerido;
          if (manualCobroId) {
            const match = todosCobrosPendientes.find(c => c.id === manualCobroId);
            if (match) {
              cobroMostrado = {
                id: match.id,
                monto: match.monto,
                unidadNumero: match.unidadNumero,
                residenteNombre: match.residenteNombre
              };
            }
          }

          const cargando = loadingIds[txn.id];

          return (
            <Card key={txn.id} className="overflow-hidden border border-gray-200 hover:border-blue-200 transition">
              <CardBody className="p-0">
                <div className="grid gap-6 p-6 md:grid-cols-12 md:items-center">

                  {/* Detalle Transferencia */}
                  <div className="space-y-1.5 md:col-span-5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                        {txn.bank}
                      </span>
                      <span className="text-xs text-gray-400">
                        {new Date(txn.email.receivedAt).toLocaleDateString("es-CL", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit"
                        })}
                      </span>
                    </div>
                    <p className="text-lg font-bold text-gray-900">
                      {formatCLP(txn.amount)}
                    </p>
                    <div className="text-xs space-y-0.5 text-gray-500">
                      <p>
                        <strong className="text-gray-700">Remitente:</strong> {txn.senderName || "No identificado"}
                      </p>
                      <p>
                        <strong className="text-gray-700">Referencia:</strong> {txn.reference || "Sin Ref"}
                      </p>
                      {txn.description && (
                        <p>
                          <strong className="text-gray-700">Comentario:</strong> &quot;{txn.description}&quot;
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Icono de enlace */}
                  <div className="hidden md:flex justify-center items-center md:col-span-1 text-gray-300">
                    <span className="text-xl">➔</span>
                  </div>

                  {/* Asignación / Propuesta */}
                  <div className="space-y-3 md:col-span-4">
                    {cobroMostrado ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-gray-900">
                            Unidad {cobroMostrado.unidadNumero}
                          </span>
                          {!manualCobroId && scoreMatch > 0 && (
                            <Badge tono={getTonoScore(scoreMatch)}>
                              {scoreMatch}% match
                            </Badge>
                          )}
                          {manualCobroId && (
                            <Badge tono="gris">
                              Asignación manual
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-gray-900">
                          {cobroMostrado.residenteNombre}
                        </p>
                        <p className="text-xs text-gray-500">
                          Cobro pendiente: {formatCLP(cobroMostrado.monto)}
                        </p>
                        {!manualCobroId && scoreMatch > 0 && (
                          <p className="text-[10px] text-gray-400 italic">
                            {getLabelScore(scoreMatch)}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="text-sm text-amber-600 bg-amber-50 p-2.5 rounded border border-amber-200">
                        ⚠️ No hay coincidencia sugerida.
                      </div>
                    )}

                    {/* Selector Manual */}
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-gray-400 block">
                        Vincular a otra deuda pendiente:
                      </label>
                      <select
                        value={manualCobroId}
                        onChange={(e) =>
                          setSelectedCobros(prev => ({ ...prev, [txn.id]: e.target.value }))
                        }
                        className="w-full text-xs border border-gray-300 rounded px-2 py-1 bg-white"
                      >
                        <option value="">
                          {cobroSugerido ? "-- Usar sugerencia --" : "-- Seleccionar Unidad --"}
                        </option>
                        {todosCobrosPendientes.map(c => (
                          <option key={c.id} value={c.id}>
                            Unidad {c.unidadNumero} - {c.residenteNombre} ({formatCLP(c.monto)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Acciones */}
                  <div className="flex flex-col gap-2 md:col-span-2 md:items-end">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleConciliar(txn.id, txn.reference || "")}
                      disabled={cargando || (!cobroSugerido && !manualCobroId)}
                      className="w-full md:w-auto"
                    >
                      {cargando ? "Conciliando..." : "Conciliar Pago"}
                    </Button>
                  </div>

                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
