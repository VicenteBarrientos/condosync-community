/**
 * Escanea una carpeta con planillas históricas de gastos comunes y detecta, de forma
 * DETERMINÍSTICA (sin LLM — un modelo local de 7B probó ser poco confiable para esta
 * clasificación semántica: ver bitácora), qué archivos son buenos candidatos a fixtures de
 * prueba para `interpretarExcel`. Reutiliza el propio detector de totales del importador
 * real (`detectarTotalDeclaradoEnHoja`), que ya es la señal que production usa para anclar
 * el monto del periodo.
 *
 * Uso:
 *   npm run triage:importer-fixtures -- "C:\ruta\a\Condominios" [--out=ruta.json] [--limit=300]
 *
 * El reporte completo (incluye contenido real de las planillas: nombres, montos, etc.) se
 * escribe fuera del repo por defecto, en el directorio temporal del sistema.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import * as XLSX from "xlsx";
import { detectarTotalDeclaradoEnHoja, obtenerResumenLibro } from "../src/lib/ia-import";

const EXTENSIONES = new Set([".xls", ".xlsx", ".xlsm", ".xlsb"]);
const PALABRAS_CLAVE_NOMBRE = /gasto|cuota|prorrateo|egres|cobro|liquidaci/i;

function parseArgs(argv: string[]) {
  const root = argv[2];
  if (!root) {
    console.error("Uso: triage-importer-fixtures.ts <carpetaRaiz> [--out=ruta.json] [--limit=300] [--model=nombre]");
    process.exit(1);
  }
  const flags = Object.fromEntries(
    argv
      .slice(3)
      .filter((a) => a.startsWith("--"))
      .map((a) => {
        const [k, v] = a.slice(2).split("=");
        return [k, v ?? "true"];
      })
  );
  return {
    root: path.resolve(root),
    out: flags.out ? path.resolve(flags.out) : path.join(os.tmpdir(), "condosync-triage-report.json"),
    limit: flags.limit ? Number(flags.limit) : 300,
  };
}

function listarArchivos(root: string, limit: number): string[] {
  const encontrados: string[] = [];
  const pila: string[] = [root];
  while (pila.length > 0 && encontrados.length < limit) {
    const dir = pila.pop()!;
    let entradas: fs.Dirent[];
    try {
      entradas = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entrada of entradas) {
      const full = path.join(dir, entrada.name);
      if (entrada.isDirectory()) {
        pila.push(full);
      } else if (EXTENSIONES.has(path.extname(entrada.name).toLowerCase()) && !entrada.name.startsWith("~$")) {
        encontrados.push(full);
        if (encontrados.length >= limit) break;
      }
    }
  }
  return encontrados;
}

type ResultadoArchivo = {
  archivo: string;
  error?: string;
  totalesDetectados?: Record<string, number>;
  nombreSospechoso?: boolean;
  resumen?: string;
  esCandidato?: boolean;
};

async function main() {
  const { root, out, limit } = parseArgs(process.argv);
  console.log(`Buscando planillas en ${root} (límite ${limit})...`);
  const archivos = listarArchivos(root, limit);
  console.log(`Encontradas ${archivos.length} planillas. Analizando (determinístico, sin LLM)...`);

  const resultados: ResultadoArchivo[] = [];
  let candidatos = 0;
  let noLegibles = 0;

  for (let i = 0; i < archivos.length; i++) {
    const archivo = archivos[i];
    const rel = path.relative(root, archivo);
    process.stdout.write(`[${i + 1}/${archivos.length}] ${rel} ... `);
    try {
      const libro = XLSX.readFile(archivo);
      const totalesDetectados: Record<string, number> = {};
      for (const nombre of libro.SheetNames) {
        const total = detectarTotalDeclaradoEnHoja(libro.Sheets[nombre]);
        if (total !== null) totalesDetectados[nombre] = total;
      }
      const nombreSospechoso = PALABRAS_CLAVE_NOMBRE.test(path.basename(archivo));
      const esCandidato = Object.keys(totalesDetectados).length > 0 || nombreSospechoso;
      const resumen = esCandidato ? obtenerResumenLibro(libro) : undefined;
      if (esCandidato) candidatos++;
      resultados.push({ archivo: rel, totalesDetectados, nombreSospechoso, resumen, esCandidato });
      console.log(esCandidato ? "candidato" : "descartado");
    } catch (err) {
      noLegibles++;
      resultados.push({ archivo: rel, error: String(err) });
      console.log("no legible");
    }
  }

  fs.writeFileSync(out, JSON.stringify(resultados, null, 2), "utf-8");
  console.log(`\nListo. ${candidatos} candidatos de ${archivos.length} planillas (${noLegibles} no legibles).`);
  console.log(`Reporte completo (incluye datos reales de las planillas) en: ${out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
