import { generateText, Output, jsonSchema, NoObjectGeneratedError, type JSONSchema7 } from "ai";
import * as XLSX from "xlsx";
import { porcentajeAValor, ESCALA_COEFICIENTE } from "./calculo";
import { aiGatewayConfigurado } from "./ai-gateway";

export function iaImportConfigurada(): boolean {
  return aiGatewayConfigurado();
}

/** Modelo servido vía Vercel AI Gateway (autenticación automática por OIDC, sin API key propia). */
const MODEL = "openai/gpt-5-mini";
const MAX_HOJA_FILAS = process.env.PROCESS_MAX_ROWS ? Number(process.env.PROCESS_MAX_ROWS) : 400; // por hoja, para no disparar el costo/latencia con planillas enormes
const MAX_SHEETS = 8;

/** Límite superior razonable para un total de gasto común mensual de un edificio (CLP). */
const TOTAL_DETECTADO_MAX = 1_000_000_000;

function limpiarYParsearNumero(val: unknown): number | null {
  // Las celdas numéricas de XLSX ya vienen como number: el "." es el punto decimal
  // de JS, no el separador de miles chileno. Convertirlas a string y despojarlas
  // de puntos las infla ~100x (o las destruye del todo si venían con ruido de
  // punto flotante tipo 1.0000000000000002). Hay que usarlas tal cual.
  if (typeof val === "number") {
    return Number.isFinite(val) && Math.abs(val) <= TOTAL_DETECTADO_MAX ? val : null;
  }
  const str = String(val ?? "").trim();
  if (!str) return null;
  const limpio = str.replace(/[\$\.\s]/g, "").replace(/,/g, ".");
  const num = Number(limpio);
  return Number.isFinite(num) && Math.abs(num) <= TOTAL_DETECTADO_MAX ? num : null;
}

/**
 * Busca, en las primeras filas (encabezados), la columna cuyo título es exactamente
 * "gasto" o "cuota base" — la cuota base real del mes, distinta de "fondo de reserva",
 * "deuda", "intereses" o "gastos comunes" (esta última ya incluye deuda/interés arrastrados).
 */
function encontrarColumnaGastoBase(filas: unknown[][]): number | null {
  const maxFilas = Math.min(filas.length, 10);
  for (let rowIndex = 0; rowIndex < maxFilas; rowIndex++) {
    const fila = filas[rowIndex];
    for (let colIndex = 0; colIndex < fila.length; colIndex++) {
      const texto = String(fila[colIndex] ?? "").trim().toLowerCase();
      if (/^(gasto|cuota( base)?)$/.test(texto)) return colIndex;
    }
  }
  return null;
}

function esFilaDeTotal(fila: unknown[]): boolean {
  return fila.some((c) => /^total$/i.test(String(c ?? "").trim()));
}

/**
 * Suma directamente los valores de una columna fila por fila (excluyendo la fila de
 * totales) — más confiable que confiar en que la fila "Total" del footer tenga esa
 * columna sumada: en planillas históricas a veces falta (ej: el footer suma fondo de
 * reserva/deuda/interés/gastos comunes pero se olvidaron de sumar la columna "gasto").
 */
function sumarColumnaDatos(filas: unknown[][], headerRowIndex: number, colIndex: number): number | null {
  let suma = 0;
  let conteo = 0;
  for (let rowIndex = headerRowIndex + 1; rowIndex < filas.length; rowIndex++) {
    const fila = filas[rowIndex];
    if (esFilaDeTotal(fila)) continue;
    const val = fila[colIndex];
    if (typeof val === "number" && Number.isFinite(val) && val > 0) {
      suma += val;
      conteo += 1;
    }
  }
  return conteo > 0 ? suma : null;
}

/** Escanea de abajo hacia arriba en búsqueda de un total de egresos/gastos declarado en la hoja. */
export function detectarTotalDeclaradoEnHoja(hoja: XLSX.WorkSheet): number | null {
  const filas = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, defval: "" });

  const palabrasClave = [
    /total\s+egresos\s+del\s+mes/i,
    /total\s+egresos/i,
    /total\s+gastos/i,
    /total\s+del\s+mes/i,
    /total\s+mensual/i,
    /total\s+general/i,
    /^total$/i
  ];

  const headerRowIndex = filas.findIndex((fila) => encontrarColumnaGastoBase([fila]) !== null);
  const colGastoBase = headerRowIndex >= 0 ? encontrarColumnaGastoBase([filas[headerRowIndex]]) : null;

  // Escanear desde la última fila hacia arriba (los totales están típicamente al final)
  for (let rowIndex = filas.length - 1; rowIndex >= 0; rowIndex--) {
    const fila = filas[rowIndex];
    for (let colIndex = 0; colIndex < fila.length; colIndex++) {
      const valorStr = String(fila[colIndex]).trim();

      const coincide = palabrasClave.some(regex => regex.test(valorStr));
      if (coincide) {
        // 0. Si identificamos la columna de "gasto"/cuota base por encabezado, priorizarla:
        // primero su valor en esta fila de totales, y si falta, sumar la columna fila por fila.
        if (colGastoBase !== null) {
          const valGastoBase = fila[colGastoBase];
          const numDirecto = valGastoBase !== undefined && valGastoBase !== "" ? limpiarYParsearNumero(valGastoBase) : null;
          if (numDirecto !== null && numDirecto > 1000) return numDirecto;

          const numSumado = sumarColumnaDatos(filas, headerRowIndex, colGastoBase);
          if (numSumado !== null && numSumado > 1000) return numSumado;
        }

        // 1. Buscar un número en la misma fila a la derecha (hasta 6 columnas más allá)
        for (let offset = 1; offset <= 6; offset++) {
          const valDerecha = fila[colIndex + offset];
          if (valDerecha !== undefined && valDerecha !== "") {
            const num = limpiarYParsearNumero(valDerecha);
            if (num !== null && num > 1000) {
              return num;
            }
          }
        }
        // 2. Buscar un número en la fila de abajo en la misma columna o adyacentes
        const filaAbajo = filas[rowIndex + 1];
        if (filaAbajo) {
          for (let offset = -1; offset <= 1; offset++) {
            const valAbajo = filaAbajo[colIndex + offset];
            if (valAbajo !== undefined && valAbajo !== "") {
              const num = limpiarYParsearNumero(valAbajo);
              if (num !== null && num > 1000) {
                return num;
              }
            }
          }
        }
      }
    }
  }
  return null;
}

/** Convierte el archivo a texto compacto (CSV por hoja con fila y letras de columnas) para pasarle a la IA. */
export function workbookATexto(buffer: Buffer): {
  texto: string;
  hojasTruncadas: string[];
  hojasOmitidas: string[];
  totalesDetectados: Record<string, number>;
} {
  const libro = XLSX.read(buffer, { type: "buffer" });
  const hojasTruncadas: string[] = [];
  // Libros con más de MAX_SHEETS hojas antes solo se truncaban en silencio: el admin nunca se
  // enteraba de que, por ejemplo, la hoja 9 con la nómina de unidades no llegó a la IA.
  const hojasOmitidas = libro.SheetNames.length > MAX_SHEETS ? libro.SheetNames.slice(MAX_SHEETS) : [];
  const bloques: string[] = [];
  const totalesDetectados: Record<string, number> = {};

  for (const nombre of libro.SheetNames.slice(0, MAX_SHEETS)) {
    const hoja = libro.Sheets[nombre];

    // Detectar total de forma determinística
    const totalDet = detectarTotalDeclaradoEnHoja(hoja);
    if (totalDet !== null) {
      totalesDetectados[nombre] = totalDet;
    }

    const filas = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, defval: "", blankrows: false });
    const truncada = filas.length > MAX_HOJA_FILAS;
    if (truncada) hojasTruncadas.push(nombre);

    const csv = filas
      .slice(0, MAX_HOJA_FILAS)
      .map((fila, index) => {
        const numFila = index + 1;
        const celdas = fila.map((c, colIndex) => {
          const colLetra = XLSX.utils.encode_col(colIndex);
          return `[${colLetra}] ${String(c ?? "").replace(/\n/g, " ")}`;
        }).join(" | ");
        return `Fila ${numFila}: ${celdas}`;
      })
      .join("\n");

    let headerHoja = `### Hoja: "${nombre}"${truncada ? ` (mostrando primeras ${MAX_HOJA_FILAS} filas)` : ""}`;
    if (totalDet !== null) {
      headerHoja += `\n* Metadato: se detectó una fila "Total" con $${totalDet} CLP en esta hoja. Si esta hoja corresponde a UN SOLO periodo/mes, úsalo como totalDeclarado. Si esta hoja lista VARIOS periodos por separado (ej. una cartola/kárdex con una fila por mes), este total probablemente sea la SUMA de todos esos periodos juntos: NO lo repitas como totalDeclarado de cada periodo individual — cada periodo debe usar el monto de su propia fila.`;
    }

    bloques.push(`${headerHoja}\n${csv}`);
  }

  return { texto: bloques.join("\n\n"), hojasTruncadas, hojasOmitidas, totalesDetectados };
}

/** Genera una muestra ligera (primeras 8 filas y columnas) para clasificar las hojas de forma económica. */
export function obtenerResumenLibro(libro: XLSX.WorkBook): string {
  const resumen: string[] = [];
  for (const nombre of libro.SheetNames.slice(0, MAX_SHEETS)) {
    const hoja = libro.Sheets[nombre];
    const filas = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, defval: "", blankrows: false });
    const muestra = filas
      .slice(0, 8)
      .map((fila, index) => {
        const numFila = index + 1;
        const celdas = fila.slice(0, 8).map((c, colIndex) => {
          const colLetra = XLSX.utils.encode_col(colIndex);
          return `[${colLetra}] ${String(c ?? "").substring(0, 40).replace(/\n/g, " ")}`;
        }).join(" | ");
        return `Fila ${numFila}: ${celdas}`;
      })
      .join("\n");
    resumen.push(`### Hoja: "${nombre}" (Muestra)\n${muestra}`);
  }
  return resumen.join("\n\n");
}

export type Procedencia = {
  hoja: string | null;
  fila: number | null;
  columna: string | null;
} | null;

export type UnidadInterpretada = {
  numero: string;
  piso: number | null;
  residenteNombre: string | null;
  residenteEmail: string | null;
  residenteTelefono: string | null;
  /** % de copropiedad si viene explícito en el Excel (ej: columna "%" o "coeficiente"). */
  coeficientePct: number | null;
  /** Monto total histórico que pagaba esa unidad (para derivar el coeficiente si no viene explícito). */
  montoHistorico: number | null;
  estadoPago: "PAGADO" | "PENDIENTE" | null;
  procedencia?: Procedencia;
};

export type PartidaInterpretada = {
  categoria: "ADMINISTRACION" | "CONSUMO" | "CONSERVACION" | "OTROS";
  descripcion: string;
  monto: number;
  /** Nombre del esquema (ver EsquemaInterpretado) al que se reparte esta partida. null/ausente = esquema por defecto. */
  esquema?: string | null;
  procedencia?: Procedencia;
};

/**
 * Grupo de reparto de coeficientes distinto del general — para condominios con varios
 * edificios/torres donde cada uno prorratea sus propios gastos entre sus propias unidades,
 * además (opcionalmente) de un pool de gastos comunes del complejo completo.
 */
export type EsquemaInterpretado = {
  nombre: string;
  /** true para el esquema que se reparte entre TODAS las unidades del complejo (gastos comunes generales). Debe haber exactamente uno. */
  esDefault: boolean;
  coeficientes: { unidadNumero: string; pct: number }[];
};

export type PeriodoGastoInterpretado = {
  mes: number;
  anio: number;
  hojaOrigen?: string | null;
  totalDeclarado?: number | null;
  partidas: PartidaInterpretada[];
};

export type PropuestaImportacion = {
  confianza: number; // 0-100
  advertencias: string[];
  edificio: {
    nombre: string | null;
    direccion: string | null;
    comuna: string | null;
    banco: string | null;
    tipoCuenta: string | null;
    numeroCuenta: string | null;
    nombreTitular: string | null;
    rutTitular: string | null;
  };
  unidades: UnidadInterpretada[];
  /** Todos los meses/periodos de gasto común detectados en el Excel, no solo el más reciente. */
  periodos: PeriodoGastoInterpretado[];
  partidas: PartidaInterpretada[];
  /**
   * Vacío/ausente = condominio de un solo esquema (comportamiento normal: usa
   * unidades[].coeficientePct). No vacío = condominio con varios grupos de reparto
   * (ej. varios edificios); en ese caso unidades[].coeficientePct debe venir null y el
   * coeficiente real de cada unidad vive en esquemas[].coeficientes.
   */
  esquemas?: EsquemaInterpretado[];
  mes: number | null;
  anio: number | null;
  fondoReservaPct: number | null;
  /** Día del mes (1-31) in que vence el pago, SOLO si viene explícito en la planilla (ej: "vence el 5"). */
  fechaVencimientoDia: number | null;
};

export type TipoHoja = "NOMINA_UNIDADES" | "GASTO_MENSUAL" | "HISTORIAL_PAGOS" | "FONDO_RESERVA" | "IGNORAR";

export type ClasificacionHoja = {
  hoja: string;
  tipo: TipoHoja;
  justificacion: string;
};

const SCHEMA_CLASIFICACION = {
  type: "object",
  properties: {
    clasificacion: {
      type: "array",
      items: {
        type: "object",
        properties: {
          hoja: { type: "string", description: "Nombre exacto de la hoja" },
          tipo: {
            type: "string",
            enum: ["NOMINA_UNIDADES", "GASTO_MENSUAL", "HISTORIAL_PAGOS", "FONDO_RESERVA", "IGNORAR"],
            description: "Clasificación de la hoja según su contenido principal"
          },
          justificacion: { type: "string", description: "Breve razón de la clasificación" }
        },
        required: ["hoja", "tipo", "justificacion"],
        additionalProperties: false,
      }
    }
  },
  required: ["clasificacion"],
  additionalProperties: false,
};

const SCHEMA_PROPUESTA = {
  type: "object",
  properties: {
    confianza: { type: "number", description: "0 a 100: qué tan seguro estás de la interpretación" },
    advertencias: {
      type: "array",
      items: { type: "string" },
      description: "Ambigüedades, datos faltantes o cosas que no pudiste interpretar con certeza",
    },
    edificio: {
      type: "object",
      properties: {
        nombre: { type: ["string", "null"] },
        direccion: { type: ["string", "null"] },
        comuna: { type: ["string", "null"] },
        banco: { type: ["string", "null"] },
        tipoCuenta: { type: ["string", "null"] },
        numeroCuenta: { type: ["string", "null"] },
        nombreTitular: { type: ["string", "null"] },
        rutTitular: { type: ["string", "null"] },
      },
      required: ["nombre", "direccion", "comuna", "banco", "tipoCuenta", "numeroCuenta", "nombreTitular", "rutTitular"],
      additionalProperties: false,
    },
    unidades: {
      type: "array",
      items: {
        type: "object",
        properties: {
          numero: { type: "string" },
          piso: { type: ["number", "null"] },
          residenteNombre: { type: ["string", "null"] },
          residenteEmail: { type: ["string", "null"] },
          residenteTelefono: { type: ["string", "null"] },
          coeficientePct: { type: ["number", "null"], description: "% de copropiedad si viene explícito" },
          montoHistorico: { type: ["number", "null"], description: "CLP que pagaba la unidad, para derivar coeficiente si no hay % explícito" },
          estadoPago: { type: ["string", "null"], enum: ["PAGADO", "PENDIENTE", null] },
          procedencia: {
            type: ["object", "null"],
            description: "De dónde en el Excel se leyó principalmente esta unidad (hoja, fila y columna de referencia)",
            properties: {
              hoja: { type: ["string", "null"], description: "Nombre de la hoja del Excel" },
              fila: { type: ["number", "null"], description: "Número de fila 1-indexed" },
              columna: { type: ["string", "null"], description: "Letra de la columna (ej: A, B, C)" },
            },
            required: ["hoja", "fila", "columna"],
            additionalProperties: false,
          },
        },
        required: ["numero", "piso", "residenteNombre", "residenteEmail", "residenteTelefono", "coeficientePct", "montoHistorico", "estadoPago", "procedencia"],
        additionalProperties: false,
      },
    },
    periodos: {
      type: "array",
      description: "Todos los meses o periodos de gasto común detectados en el Excel, no solo el último.",
      items: {
        type: "object",
        properties: {
          mes: { type: "number", description: "Mes 1-12" },
          anio: { type: "number" },
          hojaOrigen: { type: ["string", "null"], description: "Nombre exacto de la hoja del Excel de donde sale este periodo" },
          totalDeclarado: { type: ["number", "null"], description: "Debe ser igual a la suma de las partidas que reportas para este periodo (cuota_base). NUNCA incluye fondo de reserva, deuda arrastrada, interés, ni es la suma de 'total a pagar' por unidad." },
          partidas: {
            type: "array",
            description: "SOLO gastos reales del edificio ese mes (cuota_base). NUNCA incluyas fondo de reserva (va en fondoReservaPct), ni deuda morosa arrastrada, saldo anterior, intereses por mora o montos ya pagados (son saldos por unidad que el sistema calcula solo).",
            items: {
              type: "object",
              properties: {
                categoria: { type: "string", enum: ["ADMINISTRACION", "CONSUMO", "CONSERVACION", "OTROS"] },
                descripcion: { type: "string" },
                monto: { type: "number" },
                esquema: {
                  type: ["string", "null"],
                  description: "SOLO si la propuesta tiene esquemas[] (condominio multi-edificio): nombre del esquema al que se reparte esta partida (debe matchear esquemas[].nombre). null = esquema por defecto. Si el gasto original ya viene repartido en columnas por edificio/grupo, repórtalo como varias partidas separadas, una por columna con monto > 0, cada una con su esquema correspondiente.",
                },
                procedencia: {
                  type: ["object", "null"],
                  description: "De dónde en el Excel se leyó esta partida (hoja, fila y columna de referencia)",
                  properties: {
                    hoja: { type: ["string", "null"], description: "Nombre de la hoja del Excel" },
                    fila: { type: ["number", "null"], description: "Número de fila 1-indexed" },
                    columna: { type: ["string", "null"], description: "Letra de la columna (ej: A, B, C)" },
                  },
                  required: ["hoja", "fila", "columna"],
                  additionalProperties: false,
                },
              },
              required: ["categoria", "descripcion", "monto", "esquema", "procedencia"],
              additionalProperties: false,
            },
          },
        },
        required: ["mes", "anio", "hojaOrigen", "totalDeclarado", "partidas"],
        additionalProperties: false,
      },
    },
    partidas: {
      type: "array",
      items: {
        type: "object",
        properties: {
          categoria: { type: "string", enum: ["ADMINISTRACION", "CONSUMO", "CONSERVACION", "OTROS"] },
          descripcion: { type: "string" },
          monto: { type: "number" },
          esquema: {
            type: ["string", "null"],
            description: "SOLO si la propuesta tiene esquemas[] (condominio multi-edificio): nombre del esquema al que se reparte esta partida (debe matchear esquemas[].nombre). null = esquema por defecto.",
          },
          procedencia: {
            type: ["object", "null"],
            description: "De dónde en el Excel se leyó esta partida (hoja, fila y columna de referencia)",
            properties: {
              hoja: { type: ["string", "null"], description: "Nombre de la hoja del Excel" },
              fila: { type: ["number", "null"], description: "Número de fila 1-indexed" },
              columna: { type: ["string", "null"], description: "Letra de la columna (ej: A, B, C)" },
            },
            required: ["hoja", "fila", "columna"],
            additionalProperties: false,
          },
        },
        required: ["categoria", "descripcion", "monto", "esquema", "procedencia"],
        additionalProperties: false,
      },
    },
    esquemas: {
      type: "array",
      description: "SOLO usar si el condominio tiene más de un grupo de reparto de coeficientes distinto (ej: varios edificios/torres, cada uno con coeficientes que suman 100% dentro de sí mismo, no en el complejo completo). Si es un condominio simple de un solo edificio, deja este arreglo vacío [] y usa coeficientePct de cada unidad como siempre.",
      items: {
        type: "object",
        properties: {
          nombre: { type: "string", description: "Nombre del esquema, ej: 'Gastos Comunes' o 'Gastos Edificio - Roble'" },
          esDefault: { type: "boolean", description: "true SOLO para el esquema que se reparte entre TODAS las unidades del complejo (gastos comunes generales). Debe haber exactamente uno con esDefault=true." },
          coeficientes: {
            type: "array",
            description: "Coeficientes de las unidades que participan de este esquema; deben sumar 100% dentro de este esquema.",
            items: {
              type: "object",
              properties: {
                unidadNumero: { type: "string", description: "Debe matchear el campo 'numero' de una unidad en unidades[]" },
                pct: { type: "number" },
              },
              required: ["unidadNumero", "pct"],
              additionalProperties: false,
            },
          },
        },
        required: ["nombre", "esDefault", "coeficientes"],
        additionalProperties: false,
      },
    },
    mes: { type: ["number", "null"], description: "Mes (1-12) del gasto común detectado, si hay uno" },
    anio: { type: ["number", "null"] },
    fondoReservaPct: { type: ["number", "null"], description: "% de fondo de reserva sobre la cuota base, si se detecta (ej: 10 para 10%). El sistema lo usa para calcular el fondo de reserva automáticamente — nunca lo repitas como partida." },
    fechaVencimientoDia: {
      type: ["number", "null"],
      description: "Día del mes (1-31) en que vence el pago, SOLO si aparece explícito en la planilla (ej: 'vence el 5', 'plazo hasta el día 10'). null si no se menciona.",
    },
  },
  required: ["confianza", "advertencias", "edificio", "unidades", "periodos", "partidas", "esquemas", "mes", "anio", "fondoReservaPct", "fechaVencimientoDia"],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `Eres un experto en administración de condominios en Chile. Te pasan el contenido de un Excel real de un administrador — que viene con las filas numeradas como "Fila X:" y las columnas con su letra en corchetes como "[A]", "[B]".

Tu trabajo es extraer e interpretar (NO inventar) la información y devolverla con la herramienta "reportar_estructura":
- Datos del edificio si aparecen (nombre, dirección, comuna, banco/cuenta para recibir pagos).
- Cada UNIDAD (departamento/local/oficina) con su residente si hay nombre/email/teléfono. El número de unidad no siempre viene en una columna dedicada: si una hoja es la cartola/kárdex de UNA SOLA unidad (ej. el título dice "Cartola de pagos - A504" o las descripciones repiten "Gasto común mayo 2020 - A504"), usa ese número para TODAS las filas/periodos de esa hoja — no dejes unidades vacío solo porque el número está en el título en vez de en una columna.
- Coeficiente de copropiedad: si hay una columna de % explícita, úsala. Si no, pero hay un monto histórico que pagaba cada unidad (columna de "cuota", "gasto común", "total a pagar", etc.), repórtalo en montoHistorico — el sistema calculará el coeficiente proporcional automáticamente a partir de esos montos.
- Partidas del gasto del mes: si hay un desglose de gastos por ítem (sueldos, luz, agua, ascensor, etc.), repórtalas categorizadas en ADMINISTRACION (sueldos, honorarios, Previred/AFP, ACHS), CONSUMO (SAESA, ESSAL, gas, electricidad), CONSERVACION (ascensor, aseo, mantención) u OTROS. Si la planilla NO trae ese desglose por ítem sino un único monto de "gasto" por unidad (una columna que ya viene prorrateada por %, sin categorías), NUNCA dejes partidas vacío: reporta UNA sola partida con categoría OTROS, descripción genérica (ej. "Gasto común del mes") y monto igual a la suma de esa columna de gasto en todas las unidades del periodo (debe coincidir con totalDeclarado).
- Si detectas quién ya pagó y quién no (columna de estado, o si hay dos montos "a pagar" vs "pagado" que calzan), repórtalo en estadoPago.
- Fondo de reserva como % de la cuota base, en fondoReservaPct (ver regla abajo — NUNCA como partida).
- Día de vencimiento del pago si se menciona explícitamente (ej: "vence el 5 de cada mes").
- Si hay varios meses, hojas mensuales, columnas por periodo o historiales hacia atrás, reporta TODOS los meses en periodos[]. No devuelvas solo el último mes. Usa partidas/mes/anio como copia del periodo más reciente.
- Para cada periodo, incluye hojaOrigen con el nombre exacto de la hoja del Excel (por ejemplo "mar26", "abril26", "may26", "jun26"). Si aparece un total declarado del gasto común en esa hoja, inclúyelo en totalDeclarado; si no aparece, usa null. totalDeclarado es la suma exacta de las partidas que reportas para ese periodo (cuota_base) — NUNCA incluye fondo de reserva, deuda arrastrada ni interés, aunque la planilla los sume en una columna "total a pagar".
- Para cada unidad y cada partida, identifica de qué celda/columna/fila proviene del Excel original y repórtalo en "procedencia" (hoja, fila y letra de la columna, por ejemplo: { "hoja": "jun26", "fila": 5, "columna": "C" }).

ESQUEMAS MÚLTIPLES — condominios con varios edificios/torres: la mayoría de las planillas son un solo edificio con un solo prorrateo; en ese caso usa coeficientePct de cada unidad como siempre y deja esquemas: []. PERO si detectas que el condominio agrupa varios edificios/torres con coeficientes de copropiedad DISTINTOS por edificio (ej: cada edificio tiene su propia columna de % que suma 100% solo dentro de ese edificio, no en el complejo completo), o si hay una hoja que reparte cada línea de gasto en varias columnas — una por edificio más una de "gastos comunes" del complejo —, NO fuerces todo a un solo coeficientePct global ni sumes las columnas en una sola partida. En su lugar:
1. Reporta un esquema por cada grupo de reparto distinto en esquemas[]: uno con esDefault=true para el pool que se reparte entre TODAS las unidades del complejo (gastos comunes generales), y uno por cada edificio/grupo con esDefault=false — cada esquema con sus propios coeficientes, que deben sumar 100% DENTRO de ese esquema (no en el complejo).
2. Si una línea de gasto ya viene repartida en columnas por edificio/grupo en la planilla (ej: una fila "AFP Provida" con columnas "Gastos Comunes", "Edificio Roble", "Edificio Arrayán"...), repórtala como VARIAS partidas separadas — una por cada columna con monto > 0 —, todas con la misma descripción y cada una con el nombre del esquema correspondiente en el campo "esquema". Nunca sumes las columnas en una sola partida ignorando a qué esquema pertenece cada parte: eso reparte mal el gasto entre unidades que no corresponden.
3. Cuando reportes esquemas[], deja unidades[].coeficientePct en null para las unidades cuyo coeficiente real vive en esquemas[].coeficientes — no dupliques la misma información en dos lugares.

IMPORTANTE — qué NO va en partidas: estas columnas NUNCA son partidas, van aparte o se descartan:
- "Deuda morosa arrastrada", "saldo anterior", "intereses por mora", "monto ya pagado", "fecha de pago": son saldos POR UNIDAD, no gastos del edificio — el sistema los calcula solo, automáticamente, a partir del historial de cobros (saldo_anterior = deuda pendiente del mes previo; interes = saldo_anterior × tasa de mora). Repórtalos solo como referencia en advertencias si son relevantes.
- "Fondo de reserva": tampoco es una partida, aunque tenga su propia columna con un monto en CLP. Es un % derivado de la cuota base que el sistema calcula solo (fondo_reserva = cuota_base × %fondo). Repórtalo en fondoReservaPct (el % que resulte de dividir el monto de fondo de reserva por la cuota base de ese mes, ej: 59451.8 / 594518 ≈ 10%), NUNCA como partida con su propio monto.
Si incluyes cualquiera de estos en partidas, se reparten por error entre TODAS las unidades como si fueran un gasto nuevo, duplicando el cobro.

Reglas:
- NUNCA inventes datos que no estén en la planilla. Si un campo no aparece, va null.
- Si hay ambigüedad real (ej: dos columnas que podrían ser el mismo dato, o un total que no cuadra), repórtalo en advertencias en vez de adivinar.
- confianza baja (<50) si la planilla es muy confusa o te faltó info clave (ej: no encontraste ningún monto ni número de unidad claro).
- Los números de unidad se reportan como texto tal como aparecen (ej: "101", "L3", "Depto 4B").`;

export type EvaluacionImportacion = {
  puedeConfirmar: boolean;
  advertencias: string[];
  errores: string[];
  confianza: number;
};

export function evaluarPropuestaImportacion(propuesta: PropuestaImportacion): EvaluacionImportacion {
  const errores: string[] = [];
  const advertencias = [...(propuesta.advertencias ?? [])];

  const unidadesValidas = (propuesta.unidades ?? []).filter((u) => String(u?.numero ?? "").trim().length > 0);
  const unidadesSinNumero = (propuesta.unidades ?? []).filter((u) => String(u?.numero ?? "").trim().length === 0);

  if ((propuesta.unidades ?? []).length === 0) {
    errores.push("No pudimos identificar ninguna unidad en este archivo.");
  }

  if (unidadesSinNumero.length > 0) {
    errores.push(`Se encontraron ${unidadesSinNumero.length} unidad(es) sin número identificable.`);
  }

  if (unidadesValidas.length === 0) {
    errores.push("No hay unidades válidas para importar.");
  }

  if (typeof propuesta.confianza !== "number" || propuesta.confianza < 50) {
    errores.push("La interpretación tuvo muy baja confianza; revisa la propuesta antes de importar.");
  }

  if ((propuesta.periodos ?? []).length === 0 && (propuesta.partidas ?? []).length === 0) {
    advertencias.push("No se detectaron partidas de gasto común en la planilla.");
  }

  if (
    (propuesta.esquemas ?? []).length === 0 &&
    (propuesta.unidades ?? []).some((u) => u.coeficientePct == null && u.montoHistorico == null)
  ) {
    advertencias.push("Algunas unidades no tienen coeficiente ni monto histórico; el sistema podría necesitar revisión manual.");
  }

  const puedeConfirmar = errores.length === 0;
  return { puedeConfirmar, advertencias, errores, confianza: propuesta.confianza ?? 0 };
}

/** Genera un objeto estructurado según `schema`, o null si el modelo no devolvió nada usable. */
async function generarEstructurado<T>(args: {
  system: string;
  userContent: string;
  schema: JSONSchema7;
  maxOutputTokens: number;
  modelOverride?: unknown;
}): Promise<T | null> {
  const respuesta = await generateText({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    model: (args.modelOverride as any) ?? MODEL,
    system: args.system,
    prompt: args.userContent,
    maxOutputTokens: args.maxOutputTokens,
    output: Output.object({ schema: jsonSchema<T>(args.schema) }),
    maxRetries: 0,
  });
  return respuesta.output ?? null;
}

async function clasificarHojas(libro: XLSX.WorkBook, modelOverride?: unknown): Promise<ClasificacionHoja[]> {
  const resumen = obtenerResumenLibro(libro);
  const resultado = await generarEstructurado<{ clasificacion: ClasificacionHoja[] }>({
    system: "Eres un experto en planillas de gastos comunes en Chile. Tu tarea es analizar las muestras de las hojas de un archivo Excel y clasificarlas según su contenido.",
    userContent: `Muestras de las hojas del Excel:\n\n${resumen}`,
    schema: SCHEMA_CLASIFICACION as JSONSchema7,
    maxOutputTokens: 2000,
    modelOverride,
  });
  return resultado?.clasificacion ?? [];
}

/**
 * Detecta periodos de la MISMA hoja con un totalDeclarado idéntico entre sí — la firma de
 * que el modelo copió el total global de la hoja (ej. un kárdex con una fila por mes, cada
 * una con su propio cargo, y una fila "Total" al final que suma todas) en vez de calcular el
 * monto propio de cada periodo — y lo limpia a null en vez de dejar pasar un dato casi con
 * certeza erróneo (la validación de conciliación simplemente omite un totalDeclarado null en
 * vez de bloquear con un número falso). Muta los periodos en el lugar; devuelve las advertencias.
 */
/**
 * El modelo a veces devuelve hojaOrigen con espacios de más o distinta capitalización que el
 * nombre real de la hoja (ej. "jun26 " vs "jun26") — normalizar antes de agrupar/comparar evita
 * que estas dos funciones de red de seguridad (que dependen de que dos periodos compartan
 * exactamente el mismo hojaOrigen) se vuelvan frágiles justo por eso.
 */
function normalizarNombreHoja(nombre: string): string {
  return nombre.trim().toLowerCase();
}

export function limpiarTotalesDuplicadosPorHoja(periodos: PeriodoGastoInterpretado[]): string[] {
  const advertencias: string[] = [];
  // Agrupa por hoja + valor exacto (no solo por hoja): antes se agrupaba solo por hoja y
  // apenas DOS periodos cualquiera de la hoja coincidían se anulaba el totalDeclarado de TODOS
  // los periodos de esa hoja, incluidos los que no coincidían con nada y traían un total
  // legítimo y distinto. Ahora solo se anulan los periodos que de verdad comparten el mismo
  // hoja+monto exacto entre sí.
  const gruposPorHojaYValor = new Map<string, PeriodoGastoInterpretado[]>();
  for (const p of periodos) {
    if (p.hojaOrigen && p.totalDeclarado != null) {
      const clave = `${normalizarNombreHoja(p.hojaOrigen)} ${p.totalDeclarado}`;
      const lista = gruposPorHojaYValor.get(clave) ?? [];
      lista.push(p);
      gruposPorHojaYValor.set(clave, lista);
    }
  }
  for (const grupo of gruposPorHojaYValor.values()) {
    if (grupo.length < 2) continue;
    for (const p of grupo) {
      p.totalDeclarado = null;
      advertencias.push(
        `El total declarado del periodo ${p.mes}/${p.anio} (hoja "${p.hojaOrigen}") se descartó: coincidía exactamente con el de otro periodo de la misma hoja, señal de que es el total global de la hoja repetido y no el de este periodo puntual. Revisa el monto manualmente.`
      );
    }
  }
  return advertencias;
}

/**
 * Rellena totalDeclarado con el total detectado determinísticamente en la hoja de origen,
 * SOLO cuando esa hoja aporta exactamente un periodo: si una misma hoja aporta varios
 * periodos (ej. un kárdex con una fila por mes), el total detectado en la hoja es la suma de
 * todos esos periodos, no el de uno solo — aplicarlo igual duplicaría el mismo monto en cada
 * periodo y rompería la conciliación (total vs. partidas). Muta los periodos en el lugar;
 * devuelve las advertencias.
 */
export function completarTotalesFaltantes(
  periodos: PeriodoGastoInterpretado[],
  totalesDetectados: Record<string, number>
): string[] {
  const advertencias: string[] = [];
  const periodosPorHoja = new Map<string, number>();
  for (const p of periodos) {
    if (p.hojaOrigen) {
      const clave = normalizarNombreHoja(p.hojaOrigen);
      periodosPorHoja.set(clave, (periodosPorHoja.get(clave) ?? 0) + 1);
    }
  }
  const totalesDetectadosNormalizados = new Map(
    Object.entries(totalesDetectados).map(([hoja, total]) => [normalizarNombreHoja(hoja), total])
  );
  for (const p of periodos) {
    if (!p.hojaOrigen || p.totalDeclarado != null) continue;
    const clave = normalizarNombreHoja(p.hojaOrigen);
    const totalDetectado = totalesDetectadosNormalizados.get(clave);
    if (totalDetectado !== undefined && periodosPorHoja.get(clave) === 1) {
      p.totalDeclarado = totalDetectado;
      advertencias.push(
        `El total declarado para el periodo ${p.mes}/${p.anio} se completó de forma determinística desde la hoja "${p.hojaOrigen}" ($${p.totalDeclarado.toLocaleString("es-CL")} CLP).`
      );
    }
  }
  return advertencias;
}

export async function interpretarExcel(
  buffer: Buffer,
  opciones?: { modelOverride?: unknown }
): Promise<PropuestaImportacion> {
  const { texto, hojasTruncadas, hojasOmitidas, totalesDetectados } = workbookATexto(buffer);
  if (!texto.trim()) throw new Error("El archivo no tiene datos legibles.");

  // 1) Clasificar las hojas del libro primero
  const libro = XLSX.read(buffer, { type: "buffer" });
  let clasificaciones: ClasificacionHoja[] = [];
  try {
    clasificaciones = await clasificarHojas(libro, opciones?.modelOverride);
  } catch (err) {
    console.warn("Error clasificando hojas, continuando con extracción general:", err);
  }

  // 2) Armar instrucciones específicas basadas en la clasificación de hojas
  const hojasNomina = clasificaciones.filter((c) => c.tipo === "NOMINA_UNIDADES").map((c) => c.hoja);
  const hojasGastos = clasificaciones.filter((c) => c.tipo === "GASTO_MENSUAL").map((c) => c.hoja);
  const hojasHistorial = clasificaciones.filter((c) => c.tipo === "HISTORIAL_PAGOS").map((c) => c.hoja);
  const hojasIgnorar = clasificaciones.filter((c) => c.tipo === "IGNORAR").map((c) => c.hoja);

  let instruccionesEspecificas = "";
  if (hojasNomina.length > 0) {
    instruccionesEspecificas += `\n* HOJAS DE NÓMINA/CONTACTOS DETECTADAS: ${hojasNomina.map((h) => `"${h}"`).join(", ")}. Úsalas como fuente principal para extraer números de unidad, residentes, correos, teléfonos y coeficientes.`;
  }
  if (hojasGastos.length > 0) {
    instruccionesEspecificas += `\n* HOJAS DE GASTO MENSUAL DETECTADAS: ${hojasGastos.map((h) => `"${h}"`).join(", ")}. Úsalas para extraer las partidas de gastos, el total declarado de cada mes y el estado de pago (PAGADO/PENDIENTE) de las unidades.`;
  }
  if (hojasHistorial.length > 0) {
    instruccionesEspecificas += `\n* HOJAS DE HISTORIAL DE PAGOS DETECTADAS: ${hojasHistorial.map((h) => `"${h}"`).join(", ")}. Analiza estas hojas para rellenar estados de pagos pendientes o históricos de las unidades correspondientes.`;
  }
  if (hojasIgnorar.length > 0) {
    instruccionesEspecificas += `\n* HOJAS DE SOPORTE/IGNORAR: ${hojasIgnorar.map((h) => `"${h}"`).join(", ")}. Estas hojas contienen notas, parámetros o formatos antiguos; no extraigas partidas ni unidades de ellas.`;
  }

  const customPrompt = `${SYSTEM_PROMPT}\n\nInstrucciones específicas para este archivo basadas en la clasificación de hojas:${instruccionesEspecificas}`;

  // 3) Ejecutar la extracción estructurada con las instrucciones optimizadas
  let resultado: PropuestaImportacion | null;
  try {
    resultado = await generarEstructurado<PropuestaImportacion>({
      system: customPrompt,
      userContent: `Contenido del Excel:\n\n${texto}`,
      schema: SCHEMA_PROPUESTA as JSONSchema7,
      maxOutputTokens: 16000,
      modelOverride: opciones?.modelOverride,
    });
  } catch (err) {
    if (NoObjectGeneratedError.isInstance(err) && err.finishReason === "length") {
      throw new Error(
        "El archivo es demasiado grande o complejo: la respuesta de la IA se cortó antes de terminar (excedió el límite de tokens). Probá dividir el Excel en archivos más chicos (por ejemplo, por año) antes de importar."
      );
    }
    throw err;
  }

  if (!resultado) throw new Error("La IA no devolvió una estructura interpretable.");

  const propuesta = resultado;
  if (hojasTruncadas.length > 0) {
    propuesta.advertencias = [
      ...(propuesta.advertencias ?? []),
      `Hoja(s) muy grande(s), se leyeron solo las primeras ${MAX_HOJA_FILAS} filas: ${hojasTruncadas.join(", ")}.`,
    ];
  }
  if (hojasOmitidas.length > 0) {
    propuesta.advertencias = [
      ...(propuesta.advertencias ?? []),
      `El archivo tiene más de ${MAX_SHEETS} hojas: no se revisaron estas y podrían tener datos relevantes: ${hojasOmitidas.join(", ")}.`,
    ];
  }

  // 3b) Red de seguridad: si dos o más periodos de la MISMA hoja terminan con exactamente
  // el mismo totalDeclarado, es la firma de que el modelo copió el total global de la hoja
  // (ej. un kárdex con una fila por mes) en vez de calcular el monto propio de cada periodo —
  // no depende de que el modelo haya seguido bien la instrucción del prompt.
  if (Array.isArray(propuesta.periodos)) {
    propuesta.advertencias = [...(propuesta.advertencias ?? []), ...limpiarTotalesDuplicadosPorHoja(propuesta.periodos)];
  }

  // 4) Patch missing totals using deterministic scanning results as fallback.
  if (Array.isArray(propuesta.periodos)) {
    propuesta.advertencias = [
      ...(propuesta.advertencias ?? []),
      ...completarTotalesFaltantes(propuesta.periodos, totalesDetectados),
    ];
  }

  // Agregar notas de la clasificación a las advertencias para que el administrador tenga procedencia
  if (clasificaciones.length > 0) {
    const notasClasif = clasificaciones.map((c) => `Hoja "${c.hoja}" clasificada como ${c.tipo} (${c.justificacion})`);
    propuesta.advertencias = [...(propuesta.advertencias ?? []), ...notasClasif];
  }

  return propuesta;
}

export function derivarCoeficientes(
  unidades: { numero: string; coeficientePct: number | null; montoHistorico: number | null }[]
): Map<string, number> | null {
  const explicitos = unidades.filter((u) => u.coeficientePct != null);
  if (explicitos.length === unidades.length && unidades.length > 0) {
    return new Map(unidades.map((u) => [u.numero, porcentajeAValor(u.coeficientePct!)]));
  }

  // Mixto: algunas unidades traen % explícito y otras no. Antes esto descartaba el % explícito
  // de TODAS las unidades apenas una sola no lo traía, y derivaba todo desde montoHistorico —
  // perdiendo datos válidos. Ahora: las que traen % explícito lo conservan tal cual, y el resto
  // se reparte lo que quede del 100% proporcional a su monto histórico.
  const resultado = new Map<string, number>();
  let valorExplicitoAcumulado = 0;
  for (const u of explicitos) {
    const valor = porcentajeAValor(u.coeficientePct!);
    resultado.set(u.numero, valor);
    valorExplicitoAcumulado += valor;
  }

  const sinExplicito = unidades.filter((u) => u.coeficientePct == null);
  const conMonto = sinExplicito.filter((u) => u.montoHistorico != null && u.montoHistorico > 0);
  const valorRestante = ESCALA_COEFICIENTE - valorExplicitoAcumulado;
  if (conMonto.length > 0 && valorRestante > 0) {
    const total = conMonto.reduce((s, u) => s + u.montoHistorico!, 0);
    if (total > 0) {
      for (const u of conMonto) {
        resultado.set(u.numero, Math.round((u.montoHistorico! / total) * valorRestante));
      }
    }
  }

  // Unidades sin % explícito ni monto histórico quedan fuera del mapa (igual que antes) — el
  // llamador ya avisa "unidad sin coeficiente" para esquemas PORCENTAJE, que es el modo con el
  // que se crea este esquema.
  return resultado.size > 0 ? resultado : null;
}
