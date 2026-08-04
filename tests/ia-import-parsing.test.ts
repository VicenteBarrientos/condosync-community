import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import { detectarTotalDeclaradoEnHoja, obtenerResumenLibro, workbookATexto } from "../src/lib/ia-import";

/**
 * Fixtures anonimizadas pero estructuralmente fieles a planillas reales de administradores
 * (nombres/montos inventados; el layout — columnas vacías, "TOTAL " con espacio final,
 * hojas de más de 8, encabezados con % en el texto — sí replica casos reales encontrados
 * al triagear un archivo histórico de gastos comunes).
 */

function libroDeHojas(hojas: Record<string, unknown[][]>): XLSX.WorkBook {
  const libro = XLSX.utils.book_new();
  for (const [nombre, filas] of Object.entries(hojas)) {
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), nombre);
  }
  return libro;
}

test("detecta el total cuando la etiqueta 'TOTAL ' (con espacio) está corrida por una columna vacía inicial", () => {
  const hoja = XLSX.utils.aoa_to_sheet([
    ["", "CONDOMINIO EJEMPLO", ""],
    ["", "GASTOS COMUNES MARZO 2024", ""],
    ["", "Detalle", ""],
    ["", "PERSONAL", ""],
    ["", "Conserje turno día", 350000],
    ["", "Conserje turno noche", 380000],
    ["", "Administración", 400000],
    ["", "TOTAL ", 1130000],
  ]);
  assert.equal(detectarTotalDeclaradoEnHoja(hoja), 1130000);
});

test("detecta el total en una hoja sin columna vacía inicial (layout distinto en el mismo archivo)", () => {
  const hoja = XLSX.utils.aoa_to_sheet([
    ["CONDOMINIO EJEMPLO", "", ""],
    ["GASTOS COMUNES ABRIL 2024", "", ""],
    ["PERSONAL", "", ""],
    ["Sueldo encargado", 220000, ""],
    ["Administración", 250000, ""],
    ["TOTAL ", 470000, ""],
  ]);
  assert.equal(detectarTotalDeclaradoEnHoja(hoja), 470000);
});

test("workbookATexto avisa qué hojas quedaron fuera cuando el libro tiene más de 8 hojas", () => {
  const hojas: Record<string, unknown[][]> = {};
  for (let i = 1; i <= 8; i++) hojas[`Mes${i}`] = [["Detalle", "Monto"], ["Gasto genérico", 1000 * i]];
  // La novena hoja simula "listado" del caso real: la nómina de unidades, que antes se
  // descartaba en silencio sin que el administrador se enterara.
  hojas["Listado unidades"] = [["Unidad", "Residente", "%"], ["101", "Juan Pérez", 5.2]];

  const libro = libroDeHojas(hojas);
  const buffer = XLSX.write(libro, { type: "buffer", bookType: "xlsx" }) as Buffer;

  const { hojasOmitidas, texto } = workbookATexto(buffer);
  assert.deepEqual(hojasOmitidas, ["Listado unidades"]);
  assert.ok(!texto.includes("Juan Pérez"), "la hoja omitida no debería llegar al texto que se le manda a la IA");
});

test("obtenerResumenLibro conserva los % declarados en el encabezado de reparto multi-torre", () => {
  // Caso real: condominios con varias torres que prorratean el mismo pool de gastos según un
  // % propio de cada torre, escrito directamente en el título de la columna (no en una celda
  // separada) — ver 67e5a22 (soporte a esquemas múltiples).
  const libro = libroDeHojas({
    "G.C.": [
      ["CONDOMINIO EJEMPLO", "", "", "", ""],
      ["GASTOS COMUNES", "", "MES", "MARZO", 2024],
      ["", "Detalle", "Valor doc.", "Torre A (55,0%)", "Torre B (45,0%)"],
      ["", "Honorarios administración", 300000, 165000, 135000],
    ],
  });
  const resumen = obtenerResumenLibro(libro);
  assert.ok(resumen.includes("Torre A (55,0%)"));
  assert.ok(resumen.includes("Torre B (45,0%)"));
});
