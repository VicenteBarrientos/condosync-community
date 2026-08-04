import fs from "node:fs";
import { workbookATexto, obtenerResumenLibro } from "../src/lib/ia-import";
import * as XLSX from "xlsx";

const filePath = process.argv[2];
if (!filePath) {
  console.error("Uso: ts-node scripts/inspeccionar-texto-excel.ts <ruta-excel>");
  process.exit(1);
}

const buffer = fs.readFileSync(filePath);
const libro = XLSX.read(buffer, { type: "buffer" });
console.log("=== HOJAS ===", libro.SheetNames);

console.log("\n=== RESUMEN (usado para clasificar hojas) ===\n");
console.log(obtenerResumenLibro(libro));

const { texto, hojasTruncadas, hojasOmitidas, totalesDetectados } = workbookATexto(buffer);
console.log("\n=== hojasTruncadas ===", hojasTruncadas);
console.log("=== hojasOmitidas ===", hojasOmitidas);
console.log("=== totalesDetectados ===", totalesDetectados);
console.log("\n=== TEXTO COMPLETO ENVIADO A LA IA (longitud:", texto.length, ") ===\n");
console.log(texto);
