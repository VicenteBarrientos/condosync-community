import type { PeriodoGastoInterpretado, PropuestaImportacion } from "./ia-import";

export type ResultadoPeriodosImportacion = {
  periodos: PeriodoGastoInterpretado[];
  advertencias: string[];
  erroresBloqueantes: string[];
  correcciones: string[];
  confianzaCalculada: number;
};

function periodosCrudos(propuesta: PropuestaImportacion): PeriodoGastoInterpretado[] {
  if (Array.isArray(propuesta.periodos) && propuesta.periodos.length > 0) return propuesta.periodos;
  if (propuesta.partidas?.length > 0 && propuesta.mes && propuesta.anio) {
    return [{ mes: propuesta.mes, anio: propuesta.anio, partidas: propuesta.partidas }];
  }
  return [];
}

export function validarPeriodosImportacion(propuesta: PropuestaImportacion): ResultadoPeriodosImportacion {
  const advertencias: string[] = [];
  const erroresBloqueantes: string[] = [];
  const correcciones: string[] = [];
  const vistos = new Map<string, number>();
  const nombresEsquemas = new Set((propuesta.esquemas ?? []).map((e) => e.nombre));

  const periodos = periodosCrudos(propuesta)
    .map((periodo, index) => {
      let mes = Number(periodo?.mes);
      let anio = Number(periodo?.anio);
      let partidas = Array.isArray(periodo?.partidas) ? periodo.partidas : [];
      const etiqueta = `periodo #${index + 1}`;

      if (nombresEsquemas.size > 0) {
        partidas = partidas.map((p) => {
          if (p.esquema != null && !nombresEsquemas.has(p.esquema)) {
            correcciones.push(
              `La partida "${p.descripcion}" del ${etiqueta} referenciaba el esquema "${p.esquema}", que no existe; se usó el esquema por defecto.`
            );
            return { ...p, esquema: null };
          }
          return p;
        });
      }
      const hojaOrigen = periodo.hojaOrigen?.trim() || null;
      const inferido = hojaOrigen ? inferirPeriodoDesdeHoja(hojaOrigen) : null;

      if (inferido && (mes !== inferido.mes || anio !== inferido.anio)) {
        correcciones.push(`Se corrigió ${etiqueta} desde ${mes}/${anio} a ${inferido.mes}/${inferido.anio} usando la hoja "${hojaOrigen}".`);
        mes = inferido.mes;
        anio = inferido.anio;
      }

      if (partidas.length > 0 && (!Number.isInteger(mes) || mes < 1 || mes > 12 || !Number.isInteger(anio) || anio < 2000 || anio > 2100)) {
        erroresBloqueantes.push(`El ${etiqueta} no tiene mes/año válido. Corrígelo antes de importar.`);
      }
      if (partidas.length === 0) {
        advertencias.push(`El ${etiqueta} no tiene partidas detectadas.`);
      }
      if (!hojaOrigen) {
        advertencias.push(`El ${etiqueta} no tiene hoja de origen; revisa el mes/año antes de importar.`);
      }

      const totalPartidas = partidas.reduce((s, p) => s + (Number.isFinite(p.monto) ? Math.round(p.monto) : 0), 0);
      const totalDeclarado = periodo.totalDeclarado;
      if (totalDeclarado != null && Number.isFinite(totalDeclarado)) {
        const diferencia = Math.abs(Math.round(totalDeclarado) - totalPartidas);
        if (diferencia > Math.max(100, Math.round(totalPartidas * 0.005))) {
          erroresBloqueantes.push(
            `El total declarado de ${mes}/${anio} (${Math.round(totalDeclarado).toLocaleString("es-CL")}) no cuadra con sus partidas (${totalPartidas.toLocaleString("es-CL")}).`
          );
        }
      }

      const key = `${anio}-${mes}`;
      if (partidas.length > 0 && Number.isInteger(mes) && Number.isInteger(anio)) {
        const previo = vistos.get(key);
        if (previo != null) {
          erroresBloqueantes.push(
            `Hay dos periodos marcados como ${mes}/${anio} (periodos #${previo + 1} y #${index + 1}). Corrige el mes/año o excluye las partidas duplicadas antes de importar.`
          );
        } else {
          vistos.set(key, index);
        }
      }

      return { ...periodo, mes, anio, hojaOrigen, partidas };
    })
    .filter((periodo) => periodo.partidas.length > 0);

  for (let i = 1; i < periodos.length; i += 1) {
    const anterior = periodos[i - 1];
    const actual = periodos[i];
    if (anterior.anio * 12 + anterior.mes > actual.anio * 12 + actual.mes) {
      advertencias.push("Los periodos no venían en orden cronológico; se importarán ordenados por mes/año.");
      break;
    }
  }

  validarCoeficientes(propuesta, erroresBloqueantes, advertencias);

  return {
    periodos,
    advertencias,
    erroresBloqueantes,
    correcciones,
    confianzaCalculada: calcularConfianza(propuesta, periodos, advertencias, erroresBloqueantes, correcciones),
  };
}

function inferirPeriodoDesdeHoja(hoja: string): { mes: number; anio: number } | null {
  const normalizada = hoja
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const meses: Array<[RegExp, number]> = [
    [/(^|[^a-z])(ene|enero)/, 1],
    [/(^|[^a-z])(feb|febrero)/, 2],
    [/(^|[^a-z])(mar|marzo)/, 3],
    [/(^|[^a-z])(abr|abril)/, 4],
    [/(^|[^a-z])(may|mayo)/, 5],
    [/(^|[^a-z])(jun|junio)/, 6],
    [/(^|[^a-z])(jul|julio)/, 7],
    [/(^|[^a-z])(ago|agosto)/, 8],
    [/(^|[^a-z])(sep|sept|septiembre)/, 9],
    [/(^|[^a-z])(oct|octubre)/, 10],
    [/(^|[^a-z])(nov|noviembre)/, 11],
    [/(^|[^a-z])(dic|diciembre)/, 12],
  ];
  const mes = meses.find(([patron]) => patron.test(normalizada))?.[1] ?? null;
  if (!mes) return null;

  const anioCompleto = normalizada.match(/\b(20\d{2})\b/)?.[1];
  const anioCorto = normalizada.match(/(?:^|[^0-9])(\d{2})(?:[^0-9]|$)/)?.[1];
  const anio = anioCompleto ? Number(anioCompleto) : anioCorto ? 2000 + Number(anioCorto) : null;
  if (!anio) return null;
  return { mes, anio };
}

function validarCoeficientes(propuesta: PropuestaImportacion, erroresBloqueantes: string[], advertencias: string[]) {
  const unidades = propuesta.unidades ?? [];
  const esquemas = propuesta.esquemas ?? [];

  if (esquemas.length === 0) {
    const conCoef = unidades.filter((u) => u.coeficientePct != null && Number.isFinite(u.coeficientePct));
    if (conCoef.length === 0) return;
    if (conCoef.length !== unidades.length) {
      advertencias.push("Solo algunas unidades tienen coeficiente explícito; revisa coeficientes antes de importar.");
      return;
    }
    const suma = conCoef.reduce((s, u) => s + (u.coeficientePct ?? 0), 0);
    if (Math.abs(suma - 100) > 0.5) {
      erroresBloqueantes.push(`Los coeficientes explícitos suman ${suma.toFixed(2).replace(".", ",")}% en vez de 100%. Corrígelos antes de importar.`);
    }
    return;
  }

  // Condominio multi-esquema (varios edificios/torres): cada esquema se valida por separado.
  const defaults = esquemas.filter((e) => e.esDefault);
  if (defaults.length !== 1) {
    erroresBloqueantes.push(
      `Debe haber exactamente un esquema marcado como esquema por defecto (hay ${defaults.length}). Corrígelo antes de importar.`
    );
  }

  const nombresVistos = new Set<string>();
  const numerosUnidades = new Set(unidades.map((u) => u.numero));
  for (const esquema of esquemas) {
    if (nombresVistos.has(esquema.nombre)) {
      erroresBloqueantes.push(`El esquema "${esquema.nombre}" está duplicado. Corrígelo antes de importar.`);
    }
    nombresVistos.add(esquema.nombre);

    const coeficientes = esquema.coeficientes ?? [];
    if (coeficientes.length === 0) {
      advertencias.push(`El esquema "${esquema.nombre}" no tiene coeficientes.`);
      continue;
    }
    const suma = coeficientes.reduce((s, c) => s + (Number.isFinite(c.pct) ? c.pct : 0), 0);
    if (Math.abs(suma - 100) > 0.5) {
      erroresBloqueantes.push(
        `Los coeficientes del esquema "${esquema.nombre}" suman ${suma.toFixed(2).replace(".", ",")}% en vez de 100%. Corrígelos antes de importar.`
      );
    }
    for (const c of coeficientes) {
      if (!numerosUnidades.has(c.unidadNumero)) {
        advertencias.push(`El esquema "${esquema.nombre}" referencia la unidad "${c.unidadNumero}", que no aparece en la lista de unidades.`);
      }
    }
  }
}

function calcularConfianza(
  propuesta: PropuestaImportacion,
  periodos: PeriodoGastoInterpretado[],
  advertencias: string[],
  erroresBloqueantes: string[],
  correcciones: string[]
): number {
  let score = Math.min(100, Math.max(0, Math.round(Number(propuesta.confianza) || 0)));
  score -= erroresBloqueantes.length * 35;
  score -= Math.min(30, advertencias.length * 4);
  score -= Math.min(12, correcciones.length * 3);
  if (periodos.length === 0) score -= 25;
  if ((propuesta.unidades ?? []).length === 0) score -= 25;
  const unidades = propuesta.unidades ?? [];
  const residentes = unidades.filter((u) => u.residenteNombre?.trim()).length;
  if (unidades.length > 0 && residentes / unidades.length < 0.8) score -= 10;
  return Math.max(0, Math.min(100, score));
}
