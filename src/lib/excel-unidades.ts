import * as XLSX from "xlsx";

/** Encabezados de la planilla (en el orden en que se exportan). */
const COLUMNAS = ["Unidad", "Piso", "M2", "Residente", "Email", "Telefono"] as const;

export type UnidadExcel = {
  numero: string;
  piso: number | null;
  metrosCuadrados: number | null;
  residenteNombre: string;
  residenteEmail: string;
  residenteTelefono: string;
};

/** Arma el .xlsx de unidades (o una plantilla vacía con solo encabezados) y lo devuelve como Buffer. */
export function exportarUnidadesExcel(
  unidades: {
    numero: string;
    piso: number | null;
    metrosCuadrados: number | null;
    residente: { nombre: string; email: string | null; telefono: string | null } | null;
  }[]
): Buffer {
  const filas = unidades.map((u) => ({
    Unidad: u.numero,
    Piso: u.piso ?? "",
    M2: u.metrosCuadrados ?? "",
    Residente: u.residente?.nombre ?? "",
    Email: u.residente?.email ?? "",
    Telefono: u.residente?.telefono ?? "",
  }));

  const hoja = XLSX.utils.json_to_sheet(filas, { header: [...COLUMNAS] });
  hoja["!cols"] = [{ wch: 10 }, { wch: 6 }, { wch: 8 }, { wch: 28 }, { wch: 28 }, { wch: 16 }];

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Unidades");
  return XLSX.write(libro, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

/** Busca un valor de fila por varios nombres de columna posibles (case-insensitive, sin tildes). */
function valorPorAlias(fila: Record<string, unknown>, alias: string[]): string {
  const normalizar = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .trim();
  const claves = Object.keys(fila);
  for (const a of alias) {
    const clave = claves.find((k) => normalizar(k) === normalizar(a));
    if (clave !== undefined) {
      const v = fila[clave];
      return v === undefined || v === null ? "" : String(v).trim();
    }
  }
  return "";
}

export type FilaParseada =
  | { ok: true; fila: number; unidad: UnidadExcel }
  | { ok: false; fila: number; error: string };

const MAX_FILAS = 500;

/** Lee un .xlsx subido y devuelve las filas parseadas (una entrada por fila, con su error si aplica). */
export function parsearUnidadesExcel(buffer: Buffer): FilaParseada[] | { error: string } {
  let libro: XLSX.WorkBook;
  try {
    libro = XLSX.read(buffer, { type: "buffer" });
  } catch {
    return { error: "No pudimos leer el archivo. ¿Es un .xlsx válido?" };
  }

  const nombreHoja = libro.SheetNames[0];
  if (!nombreHoja) return { error: "El archivo no tiene ninguna hoja." };
  const filasCrudas = XLSX.utils.sheet_to_json<Record<string, unknown>>(libro.Sheets[nombreHoja], { defval: "" });

  if (filasCrudas.length === 0) return { error: "El archivo no tiene filas de datos." };
  if (filasCrudas.length > MAX_FILAS) return { error: `Máximo ${MAX_FILAS} filas por archivo.` };

  return filasCrudas.map((fila, i): FilaParseada => {
    const numeroFila = i + 2; // +1 por índice 0, +1 por la fila de encabezado
    const numero = valorPorAlias(fila, ["Unidad", "Numero", "Número", "N°", "Depto"]);
    if (!numero) return { ok: false, fila: numeroFila, error: "Falta el número/nombre de la unidad." };

    const pisoTxt = valorPorAlias(fila, ["Piso"]);
    const piso = pisoTxt === "" ? null : Number.parseInt(pisoTxt, 10);
    if (piso !== null && !Number.isFinite(piso)) {
      return { ok: false, fila: numeroFila, error: `"${numero}": el piso debe ser un número.` };
    }

    const m2Txt = valorPorAlias(fila, ["M2", "M²", "Metros", "Metros Cuadrados"]);
    const metrosCuadrados = m2Txt === "" ? null : Number.parseFloat(m2Txt);
    if (metrosCuadrados !== null && !Number.isFinite(metrosCuadrados)) {
      return { ok: false, fila: numeroFila, error: `"${numero}": los m² deben ser un número.` };
    }

    const residenteEmail = valorPorAlias(fila, ["Email", "Correo", "Mail"]);
    if (residenteEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(residenteEmail)) {
      return { ok: false, fila: numeroFila, error: `"${numero}": el email "${residenteEmail}" no es válido.` };
    }

    return {
      ok: true,
      fila: numeroFila,
      unidad: {
        numero,
        piso,
        metrosCuadrados,
        residenteNombre: valorPorAlias(fila, ["Residente", "Nombre", "Propietario"]),
        residenteEmail,
        residenteTelefono: valorPorAlias(fila, ["Telefono", "Teléfono", "Fono", "Celular"]),
      },
    };
  });
}
