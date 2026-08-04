"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { interpretarExcel, derivarCoeficientes, evaluarPropuestaImportacion, type PropuestaImportacion } from "@/lib/ia-import";
import { validarPeriodosImportacion } from "@/lib/ia-import-periodos";
import { calcularCobrosCondominio } from "@/lib/calculo-cobros";
import { porcentajeAValor } from "@/lib/calculo";
import { crearResumenLoteImportacion } from "@/lib/importer-batch";
import {
  type IAInterpretarState,
  type IAConfirmarState,
  str,
} from "./types";
import { eliminarBlobsHuerfanos } from "@/lib/blob-lifecycle";

/**
 * Sube el Excel y le pide a Claude que lo interprete. NO escribe nada en la base — solo
 * devuelve la propuesta para que el administrador la revise antes de confirmar.
 */
export async function interpretarExcelConIA(_prev: IAInterpretarState, formData: FormData): Promise<IAInterpretarState> {
  const user = await requireUser();
  if (user.esDemo) return { error: "La importación con IA está desactivada en modo demo." };
  const condominioId = str(formData, "condominioId");
  if (!condominioId) return { error: "Falta el edificio." };

  const condominio = await prisma.condominio.findFirst({
    where: { id: condominioId, userId: user.id },
    select: { id: true, esDemo: true },
  });
  if (!condominio) return { error: "No encontramos el edificio o no tienes permiso." };
  if (condominio.esDemo) return { error: "La importación con IA está desactivada en modo demo." };

  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Selecciona un archivo." };

  try {
    const buffer = Buffer.from(await archivo.arrayBuffer());
    const propuesta = await interpretarExcel(buffer);

    // Auto-reconciliation of resident names & contact details:
    const dbUnidades = await prisma.unidad.findMany({
      where: { condominioId },
      select: {
        numero: true,
        residente: {
          select: {
            nombre: true,
            email: true,
            telefono: true,
          }
        }
      },
    });
    const dbUnidadesMap = new Map(
      dbUnidades.map((u) => [
        u.numero,
        {
          numero: u.numero,
          residenteNombre: u.residente?.nombre || null,
          residenteEmail: u.residente?.email || null,
          residenteTelefono: u.residente?.telefono || null,
        }
      ])
    );
    const advertenciasReconciliacion: string[] = [];

    if (Array.isArray(propuesta.unidades)) {
      for (const u of propuesta.unidades) {
        const dbUnit = dbUnidadesMap.get(u.numero);
        if (dbUnit && dbUnit.residenteNombre && u.residenteNombre) {
          const excelNombre = u.residenteNombre;
          const dbNombre = dbUnit.residenteNombre;

          if (excelNombre !== dbNombre && sonNombresSimilares(excelNombre, dbNombre)) {
            u.residenteNombre = dbNombre;
            if (!u.residenteEmail && dbUnit.residenteEmail) u.residenteEmail = dbUnit.residenteEmail;
            if (!u.residenteTelefono && dbUnit.residenteTelefono) u.residenteTelefono = dbUnit.residenteTelefono;
            advertenciasReconciliacion.push(
              `Unidad ${u.numero}: se unificó el residente "${excelNombre}" con el registrado en el sistema "${dbNombre}" y se heredaron sus datos de contacto.`
            );
          }
        }
      }
    }

    const evaluar = evaluarPropuestaImportacion(propuesta);
    if (!evaluar.puedeConfirmar) {
      return {
        error: evaluar.errores[0] ?? "La propuesta no pasó la validación de seguridad.",
      };
    }

    const advertenciasConsolidadas = [
      ...advertenciasReconciliacion,
      ...(evaluar.advertencias ?? []),
    ];

    return { ok: true, propuestaJson: JSON.stringify({ ...propuesta, advertencias: advertenciasConsolidadas }) };
  } catch (e) {
    console.error("Error interpretando Excel con IA:", e);
    return { error: "No pudimos interpretar el archivo. Intenta de nuevo o usa la carga manual en Unidades." };
  }
}

const MAX_UNIDADES = 300;

/** Persiste la propuesta ya revisada por el administrador, reutilizando el motor de cálculo verificado. */
export async function confirmarImportacionIA(_prev: IAConfirmarState, formData: FormData): Promise<IAConfirmarState> {
  const user = await requireUser();
  if (user.esDemo) return { error: "La importación con IA está desactivada en modo demo." };
  const condominioId = str(formData, "condominioId");
  if (!condominioId) return { error: "Falta el edificio." };

  const condominio = await prisma.condominio.findFirst({
    where: { id: condominioId, userId: user.id },
    select: {
      id: true,
      esDemo: true,
      banco: true,
      tipoCuenta: true,
      numeroCuenta: true,
      nombreTitular: true,
      rutTitular: true,
      fondoReservaModo: true,
    },
  });
  if (!condominio) return { error: "No encontramos el edificio o no tienes permiso." };
  if (condominio.esDemo) return { error: "La importación con IA está desactivada en modo demo." };

  let propuesta: PropuestaImportacion;
  try {
    propuesta = JSON.parse(str(formData, "propuestaJson"));
  } catch {
    return { error: "La propuesta no es válida. Vuelve a interpretar el archivo." };
  }
  if (!Array.isArray(propuesta.unidades) || propuesta.unidades.length === 0) {
    return { error: "No hay unidades para importar." };
  }
  if (propuesta.unidades.length > MAX_UNIDADES) {
    return { error: `Máximo ${MAX_UNIDADES} unidades por importación.` };
  }

  const validacionPeriodos = validarPeriodosImportacion(propuesta);
  if (validacionPeriodos.erroresBloqueantes.length > 0) {
    return { error: validacionPeriodos.erroresBloqueantes.join(" ") };
  }

  const confianzaEfectiva = Math.min(propuesta.confianza ?? 0, validacionPeriodos.confianzaCalculada);
  const requiereRevision =
    confianzaEfectiva < 70 ||
    (propuesta.advertencias ?? []).length > 0 ||
    validacionPeriodos.advertencias.length > 0 ||
    validacionPeriodos.correcciones.length > 0;
  if (requiereRevision && str(formData, "revisionConfirmada") !== "1") {
    return { error: "Revisa las advertencias y confirma manualmente la propuesta antes de importar." };
  }

  const advertencias = [...(propuesta.advertencias ?? [])];
  advertencias.push(...validacionPeriodos.correcciones);
  advertencias.push(...validacionPeriodos.advertencias);

  // Validar también usando la evaluación general de seguridad
  const evaluar = evaluarPropuestaImportacion(propuesta);
  if (!evaluar.puedeConfirmar) {
    return { error: evaluar.errores[0] ?? "La propuesta no pasó la validación de seguridad." };
  }

  // Crear registro de lote de importación
  const resumenLote = crearResumenLoteImportacion(propuesta);
  const loteImportacion = await prisma.importBatch.create({
    data: {
      condominioId,
      origen: resumenLote.origen,
      unidades: resumenLote.unidades,
      periodos: resumenLote.periodos,
      partidas: resumenLote.partidas,
      montoTotal: resumenLote.montoTotal,
      fechaVencimientoDia: resumenLote.fechaVencimientoDia,
      estado: "PENDIENTE",
      metadata: JSON.stringify({ advertencias }),
    },
  });

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      // 1) Datos bancarios del edificio: solo se completan si HOY están vacíos (nunca se pisa
      // algo que el administrador ya haya configurado a mano). nombre/dirección/comuna son
      // obligatorios desde que se crea el edificio, así que nunca están realmente en blanco.
      const datosEdificio = propuesta.edificio ?? {};
      const camposBancarios = ["banco", "tipoCuenta", "numeroCuenta", "nombreTitular", "rutTitular"] as const;
      const actualizacionEdificio: Partial<Record<(typeof camposBancarios)[number], string>> = {};
      for (const campo of camposBancarios) {
        const valor = datosEdificio[campo];
        if (valor && !condominio[campo]) actualizacionEdificio[campo] = valor;
      }
      if (Object.keys(actualizacionEdificio).length > 0) {
        await tx.condominio.update({ where: { id: condominioId }, data: actualizacionEdificio });
      }

      // 1b) Fondo de reserva: solo si el edificio TODAVÍA no tiene uno configurado (no pisamos
      // lo que el administrador ya haya definido a mano en la pantalla de Coeficientes).
      const fondoPct = propuesta.fondoReservaPct;
      const fondoPctValido = typeof fondoPct === "number" && Number.isFinite(fondoPct) && fondoPct > 0 && fondoPct <= 100;
      if (fondoPctValido && condominio.fondoReservaModo == null) {
        await tx.condominio.update({
          where: { id: condominioId },
          data: { fondoReservaModo: "PORCENTAJE", fondoReservaValor: Math.round(fondoPct * 100) },
        });
      } else if (fondoPctValido) {
        advertencias.push("Este edificio ya tenía fondo de reserva configurado: no se modificó. Revísalo en la pantalla de Coeficientes si es necesario.");
      }

      // 2) Unidades + residentes: upsert por número (igual criterio que la carga manual de Excel).
      const unidadesValidas = propuesta.unidades
        .map((u) => ({ ...u, numero: String(u.numero ?? "").trim() }))
        .filter((u) => u.numero.length > 0);
      const numerosVistos = new Set<string>();
      const unidadesUnicas = unidadesValidas.filter((u) => {
        if (numerosVistos.has(u.numero)) {
          advertencias.push(`Unidad "${u.numero}" aparecía repetida en el archivo; se usó la primera.`);
          return false;
        }
        numerosVistos.add(u.numero);
        return true;
      });

      const existentes = new Set(
        (await tx.unidad.findMany({ where: { condominioId }, select: { numero: true } })).map((u) => u.numero)
      );

      // Unidades nuevas: createMany en una sola query (antes era un upsert secuencial por
      // unidad, hasta 300 round trips en el peor caso dentro de una transacción con timeout de
      // 20s — justo el caso más pesado, el alta inicial completa de un condominio grande, es el
      // que más se beneficia). Las unidades que YA existen (reimportación sobre un condominio ya
      // cargado) siguen actualizándose una por una: Prisma no soporta updateMany con datos
      // distintos por fila sin SQL crudo, y en la práctica son muchas menos que un alta inicial.
      const nuevas = unidadesUnicas.filter((u) => !existentes.has(u.numero));
      const existentesEnPropuesta = unidadesUnicas.filter((u) => existentes.has(u.numero));

      if (nuevas.length > 0) {
        await tx.unidad.createMany({
          data: nuevas.map((u) => ({ condominioId, numero: u.numero, piso: u.piso ?? null })),
        });
      }

      for (const u of existentesEnPropuesta) {
        const residenteData =
          u.residenteNombre && u.residenteNombre.trim()
            ? { nombre: u.residenteNombre.trim(), email: u.residenteEmail || null, telefono: u.residenteTelefono || null }
            : null;
        await tx.unidad.update({
          where: { condominioId_numero: { condominioId, numero: u.numero } },
          data: {
            piso: u.piso ?? undefined,
            residente: residenteData ? { upsert: { create: residenteData, update: residenteData } } : undefined,
          },
        });
      }

      const unidadesCreadas = nuevas.length;
      const unidadesActualizadas = existentesEnPropuesta.length;

      const unidadesConId = await tx.unidad.findMany({
        where: { condominioId, numero: { in: unidadesUnicas.map((u) => u.numero) } },
        select: { id: true, numero: true },
      });
      const idPorNumero = new Map(unidadesConId.map((u) => [u.numero, u.id]));

      // Residentes de las unidades NUEVAS: otra createMany en una sola query (las de unidades
      // existentes ya se resolvieron arriba con upsert por fila, junto con su unidad).
      const residentesNuevos = nuevas
        .filter((u) => u.residenteNombre && u.residenteNombre.trim())
        .map((u) => {
          const unidadId = idPorNumero.get(u.numero);
          return unidadId
            ? {
                unidadId,
                nombre: u.residenteNombre!.trim(),
                email: u.residenteEmail || null,
                telefono: u.residenteTelefono || null,
              }
            : null;
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);
      if (residentesNuevos.length > 0) {
        await tx.residente.createMany({ data: residentesNuevos });
      }

      // Identificar cuáles IDs corresponden a unidades creadas en esta importación
      const creadasUnidadesIds = unidadesConId
        .filter((u) => !existentes.has(u.numero))
        .map((u) => u.id);

      // 3) Coeficientes: solo si el edificio TODAVÍA no tiene un esquema default (no pisamos
      // coeficientes ya configurados a mano — quedaría como advertencia para revisión manual).
      let esquemaCreado = false;
      const creadoEsquemaIds: string[] = [];
      const esquemaIdPorNombre = new Map<string, string>();
      // Lectura fresca DENTRO de la transacción — el snapshot de `condominio` se leyó antes de
      // empezar la transacción, así que dos confirmaciones concurrentes (doble clic, dos
      // pestañas) podían leer ambas "0 esquemas" y crear dos esquemas esDefault=true. Re-consultar
      // acá, justo antes de decidir, angosta la ventana de carrera a lo que dura esta transacción.
      const tieneEsquemaDefault =
        (await tx.esquemaCoeficiente.count({ where: { condominioId, esDefault: true } })) > 0;
      if (!tieneEsquemaDefault) {
        const esquemasMultiples = propuesta.esquemas ?? [];
        if (esquemasMultiples.length > 0) {
          for (const esquema of esquemasMultiples) {
            const coeficientes = (esquema.coeficientes ?? [])
              .filter((c) => idPorNumero.has(c.unidadNumero))
              .map((c) => ({ unidadId: idPorNumero.get(c.unidadNumero)!, valor: porcentajeAValor(c.pct) }));
            if (coeficientes.length === 0) continue;
            const creado = await tx.esquemaCoeficiente.create({
              data: {
                nombre: esquema.nombre,
                modo: "PORCENTAJE",
                esDefault: esquema.esDefault,
                condominioId,
                coeficientes: { create: coeficientes },
              },
            });
            esquemaCreado = true;
            creadoEsquemaIds.push(creado.id);
            esquemaIdPorNombre.set(esquema.nombre, creado.id);
          }
          if (!esquemaCreado) {
            advertencias.push("No se detectaron coeficientes válidos en los esquemas reportados: revisa la pantalla de Coeficientes antes de crear el primer cobro.");
          }
        } else {
          const coefPorNumero = derivarCoeficientes(unidadesUnicas);
          if (coefPorNumero) {
            const esquema = await tx.esquemaCoeficiente.create({
              data: {
                nombre: "General",
                modo: "PORCENTAJE",
                esDefault: true,
                condominioId,
                coeficientes: {
                  create: [...coefPorNumero.entries()]
                    .filter(([numero]) => idPorNumero.has(numero))
                    .map(([numero, valor]) => ({ unidadId: idPorNumero.get(numero)!, valor })),
                },
              },
            });
            esquemaCreado = true;
            creadoEsquemaIds.push(esquema.id);
          } else {
            advertencias.push("No se detectaron coeficientes ni montos históricos: revisa la pantalla de Coeficientes antes de crear el primer cobro.");
          }
        }
      } else {
        advertencias.push("Este edificio ya tenía coeficientes configurados: no se modificaron. Revísalos en la pantalla de Coeficientes si es necesario.");
      }

      // 4) Gastos comunes (uno por cada periodo/mes detectado en el archivo) — el motor
      // verificado calcula las cuotas de cada uno; la IA solo aportó las partidas y (si venía
      // en el Excel) quién pagó. Los periodos anteriores al más reciente son historial: se
      // crean ya PAGADOS (ya deben estar resueltos); solo el último queda PENDIENTE y refleja
      // el estadoPago que trajo el Excel para cada unidad.
      const periodos = [...validacionPeriodos.periodos].sort((a, b) => a.anio * 12 + a.mes - (b.anio * 12 + b.mes));

      let gastosCreados = 0;
      const creadosGastosIds: string[] = [];
      const ultimoPeriodo = periodos.at(-1);
      for (const periodo of periodos) {
        const yaExiste = await tx.gastoComun.findUnique({
          where: { condominioId_mes_anio: { condominioId, mes: periodo.mes, anio: periodo.anio } },
          select: { id: true },
        });
        if (yaExiste) {
          advertencias.push(`Ya existe un cobro para ${periodo.mes}/${periodo.anio}: no se creó automáticamente.`);
          continue;
        }

        const partidasNuevas = periodo.partidas
          .filter((p) => Number.isFinite(p.monto) && p.monto > 0 && p.descripcion?.trim())
          .map((p) => ({
            categoria: p.categoria,
            descripcion: p.descripcion.trim(),
            monto: Math.round(p.monto),
            esquemaId: p.esquema ? (esquemaIdPorNombre.get(p.esquema) ?? null) : null,
          }));
        if (partidasNuevas.length === 0) continue;

        const { cobros, advertencias: advMotor } = await calcularCobrosCondominio({
          condominioId,
          partidas: partidasNuevas,
          mes: periodo.mes,
          anio: periodo.anio,
          db: tx,
        });
        advertencias.push(...advMotor);

        // Fecha de vencimiento: la que detectó la IA en la planilla, o el día 5 por defecto
        // (dato histórico real — sin esto, ningún cobro pendiente se marca "Moroso" ni entra
        // en el flujo de avisos, aunque en la planilla original ya estuviera vencido).
        // El cobro es del período facturado (periodo.mes, 1–12); el vencimiento cae en el
        // mes SIGUIENTE. En Date(year, monthIndex, day) el monthIndex es 0–11, así que
        // pasar periodo.mes (sin -1) apunta al mes siguiente (ej. junio=6 → julio).
        // Diciembre rueda solo a enero del año siguiente.
        const diasEnMesVenc = new Date(periodo.anio, periodo.mes + 1, 0).getDate();
        const diaVenc = Math.min(
          propuesta.fechaVencimientoDia && propuesta.fechaVencimientoDia >= 1 ? propuesta.fechaVencimientoDia : 5,
          diasEnMesVenc
        );
        const fechaVencimiento = new Date(periodo.anio, periodo.mes, diaVenc, 23, 59, 59);

        const esUltimoPeriodo = ultimoPeriodo?.mes === periodo.mes && ultimoPeriodo?.anio === periodo.anio;
        if (esUltimoPeriodo && !propuesta.fechaVencimientoDia) {
          advertencias.push(
            `No se detectó una fecha de vencimiento en la planilla: se usó el día ${diaVenc} por defecto. Ajústala en "Editar" el cobro si es necesario.`
          );
        }

        const montoTotal = partidasNuevas.reduce((s, p) => s + p.monto, 0);
        const gasto = await tx.gastoComun.create({
          data: {
            condominioId,
            mes: periodo.mes,
            anio: periodo.anio,
            montoTotal,
            descripcion: "Importado con IA desde Excel",
            fechaVencimiento,
            partidas: { create: partidasNuevas },
            cobros: {
              create: cobros.map((c) => ({
                unidadId: c.unidadId,
                montoCuota: c.montoCuota,
                montoFondo: c.montoFondo,
                saldoAnterior: c.saldoAnterior,
                interes: c.interes,
                montoMultas: c.montoMultas,
                monto: c.monto,
                estado: esUltimoPeriodo ? ("PENDIENTE" as const) : ("PAGADO" as const),
                fechaPago: esUltimoPeriodo ? null : new Date(),
              })),
            },
          },
          include: { cobros: { select: { id: true, unidadId: true } } },
        });
        gastosCreados += 1;
        creadosGastosIds.push(gasto.id);

        // Estado de pago histórico del ÚLTIMO periodo (dato real de la planilla, no calculado):
        // se aplica después de crear el cobro con el motor, solo para las unidades que la IA marcó.
        // Todas reciben el mismo dato (estado + fechaPago), así que un solo updateMany reemplaza
        // lo que antes era un update secuencial por unidad (hasta 300 round trips en el peor caso).
        if (esUltimoPeriodo) {
          const cobroIdPorUnidad = new Map(gasto.cobros.map((c) => [c.unidadId, c.id]));
          const cobroIdsPagados = unidadesUnicas
            .filter((u) => u.estadoPago === "PAGADO")
            .map((u) => {
              const unidadId = idPorNumero.get(u.numero);
              return unidadId ? cobroIdPorUnidad.get(unidadId) : undefined;
            })
            .filter((id): id is string => Boolean(id));
          if (cobroIdsPagados.length > 0) {
            await tx.cobro.updateMany({
              where: { id: { in: cobroIdsPagados } },
              data: { estado: "PAGADO", fechaPago: new Date() },
            });
          }
        }
      }

      const gastoCreado = gastosCreados > 0;

      // Actualizar registro de lote de importación a completado
      await tx.importBatch.update({
        where: { id: loteImportacion.id },
        data: {
          estado: "COMPLETADO",
          metadata: JSON.stringify({
            advertencias,
            unidadesCreadas,
            unidadesActualizadas,
            esquemaCreado,
            gastosCreados,
            creadasUnidadesIds,
            creadoEsquemaIds,
            creadosGastosIds,
          }),
        },
      });

      return { ok: true, unidadesCreadas, unidadesActualizadas, esquemaCreado, gastoCreado, gastosCreados, advertencias };
    }, { timeout: 20000 });

    revalidatePath(`/edificios/${condominioId}`);
    revalidatePath(`/edificios/${condominioId}/coeficientes`);
    return resultado;
  } catch (err) {
    console.error("Error confirmando importación IA:", err);
    await prisma.importBatch.update({
      where: { id: loteImportacion.id },
      data: {
        estado: "FALLIDO",
        metadata: JSON.stringify({ error: String(err), advertencias }),
      },
    });
    return { error: "No se pudo completar la transacción de importación." };
  }
}

/** Deshace una importación eliminando las entidades creadas por ella y marcando el lote como ANULADO. */
export async function deshacerImportacion(condominioId: string, batchId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (!condominioId || !batchId) return { ok: false, error: "Faltan parámetros." };

  const condominio = await prisma.condominio.findFirst({
    where: { id: condominioId, userId: user.id },
    select: { id: true },
  });
  if (!condominio) return { ok: false, error: "No encontramos el edificio o no tienes permiso." };

  const batch = await prisma.importBatch.findFirst({
    where: { id: batchId, condominioId },
  });
  if (!batch) return { ok: false, error: "No encontramos la importación." };
  if (batch.estado !== "COMPLETADO") return { ok: false, error: "Esta importación no se puede deshacer." };

  let meta: {
    creadasUnidadesIds?: string[];
    creadoEsquemaIds?: string[];
    creadosGastosIds?: string[];
    advertencias?: string[];
  } = {};
  try {
    meta = JSON.parse(batch.metadata ?? "{}");
  } catch {
    return { ok: false, error: "Error al leer metadatos de la importación." };
  }

  const { creadasUnidadesIds = [], creadoEsquemaIds = [], creadosGastosIds = [] } = meta;

  // Verificación de seguridad: si alguno de los cobros en los gastos creados
  // ha sido pagado (y no estaba pagado originalmente como histórico), bloquear el deshacer.
  // Un cobro se considera pagado más tarde si tiene estado PAGADO y su fechaPago
  // es posterior a la creación del lote (umbral de 2 minutos).
  const threshold = new Date(batch.createdAt.getTime() + 120 * 1000);
  const paidLater = await prisma.cobro.findFirst({
    where: {
      gastoComunId: { in: creadosGastosIds },
      estado: "PAGADO",
      fechaPago: { gt: threshold },
    },
    select: { id: true },
  });
  if (paidLater) {
    return {
      ok: false,
      error: "No se puede deshacer la importación porque ya se registraron pagos de residentes después de la carga.",
    };
  }

  const comprobantes = await prisma.comprobante.findMany({
    where: { partida: { gastoComunId: { in: creadosGastosIds } } },
    select: { url: true },
  });

  try {
    await prisma.$transaction(async (tx) => {
      // 1) Eliminar gastos creados (cascada a partidas y cobros)
      if (creadosGastosIds.length > 0) {
        await tx.gastoComun.deleteMany({
          where: { id: { in: creadosGastosIds } },
        });
      }

      // 2) Eliminar esquema(s) creado(s) (cascada a coeficientes)
      if (creadoEsquemaIds.length > 0) {
        await tx.esquemaCoeficiente.deleteMany({
          where: { id: { in: creadoEsquemaIds } },
        });
      }

      // 3) Eliminar unidades creadas (cascada a residentes y coeficientes)
      if (creadasUnidadesIds.length > 0) {
        await tx.unidad.deleteMany({
          where: { id: { in: creadasUnidadesIds } },
        });
      }

      // 4) Marcar batch como ANULADO
      await tx.importBatch.update({
        where: { id: batch.id },
        data: { estado: "ANULADO" },
      });
    });

    await eliminarBlobsHuerfanos(comprobantes.map((item) => item.url));

    revalidatePath(`/edificios/${condominioId}`);
    return { ok: true };
  } catch (err) {
    console.error("Error deshaciendo importación:", err);
    return { ok: false, error: "No pudimos deshacer la importación debido a restricciones de base de datos." };
  }
}

function normalizarNombre(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // quitar acentos
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, ""); // quitar puntuación
}

function calcularDistanciaLevenshtein(a: string, b: string): number {
  const tmp: number[][] = [];
  let i, j;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  for (i = 0; i <= a.length; i++) tmp[i] = [i];
  for (j = 0; j <= b.length; j++) tmp[0][j] = j;
  for (i = 1; i <= a.length; i++) {
    for (j = 1; j <= b.length; j++) {
      tmp[i][j] = Math.min(
        tmp[i - 1][j] + 1, // deletion
        tmp[i][j - 1] + 1, // insertion
        tmp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1) // substitution
      );
    }
  }
  return tmp[a.length][b.length];
}

function sonNombresSimilares(nombreA: string, nombreB: string): boolean {
  const normA = normalizarNombre(nombreA);
  const normB = normalizarNombre(nombreB);
  if (!normA || !normB) return false;

  // 1. Coincidencia exacta
  if (normA === normB) return true;

  // 2. Distancia de Levenshtein pequeña (faltas de ortografía o acentos menores)
  const dist = calcularDistanciaLevenshtein(normA, normB);
  const maxLen = Math.max(normA.length, normB.length);
  if (dist <= 2 || (maxLen > 8 && dist / maxLen <= 0.2)) {
    return true;
  }

  // 3. Caso de abreviación de apellido/segundo nombre: "Valentina Rojas" vs "Valentina R."
  const palabrasA = normA.split(/\s+/);
  const palabrasB = normB.split(/\s+/);

  if (palabrasA.length > 0 && palabrasB.length > 0) {
    const primerNombreA = palabrasA[0];
    const primerNombreB = palabrasB[0];
    if (primerNombreA === primerNombreB) {
      const apellidoA = palabrasA.slice(1).join(" ");
      const apellidoB = palabrasB.slice(1).join(" ");
      if (apellidoA.length === 1 && apellidoB.startsWith(apellidoA)) return true;
      if (apellidoB.length === 1 && apellidoA.startsWith(apellidoB)) return true;
    }
  }

  return false;
}
