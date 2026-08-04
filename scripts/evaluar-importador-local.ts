import fs from "node:fs";
import path from "node:path";
import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

// Limitar filas por hoja en la evaluación local para evitar prompts masivos que causen timeout en Ollama
process.env.PROCESS_MAX_ROWS = "80";

import { createOpenAI } from "@ai-sdk/openai";
import * as XLSX from "xlsx";
import { interpretarExcel, evaluarPropuestaImportacion, detectarTotalDeclaradoEnHoja, type PropuestaImportacion } from "../src/lib/ia-import";
import { validarPeriodosImportacion } from "../src/lib/ia-import-periodos";

const DEFAULT_MODEL = "qwen2.5:14b";
const OLLAMA_URL = "http://localhost:11434";

interface FileResult {
  filename: string;
  status: "EXITO" | "FALLO" | "ERROR_SISTEMA" | "DESCARTADO";
  timeSeconds: number;
  confianzaIA: number;
  confianzaCalculada: number;
  unidadesCount: number;
  periodosCount: number;
  errores: string[];
  advertencias: string[];
}

function getExcelFilesRecursive(dir: string): string[] {
  let results: string[] = [];
  const list = fs.readdirSync(dir);
  const excelExtensions = [".xls", ".xlsx", ".xlsb"];

  list.forEach((file) => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getExcelFilesRecursive(filePath));
    } else {
      const ext = path.extname(file).toLowerCase();
      if (excelExtensions.includes(ext) && !file.startsWith("~$")) {
        results.push(filePath);
      }
    }
  });
  return results;
}

function escribirReportes(
  results: FileResult[],
  globalStartTime: number,
  folderPath: string,
  modelName: string,
  esVivo: boolean = false
) {
  const globalDuration = (Date.now() - globalStartTime) / 1000;
  const exitos = results.filter((r) => r.status === "EXITO").length;
  const fallos = results.filter((r) => r.status === "FALLO").length;
  const erroresSistema = results.filter((r) => r.status === "ERROR_SISTEMA").length;
  const descartados = results.filter((r) => r.status === "DESCARTADO").length;

  const reportPathMd = path.join(folderPath, `reporte-evaluacion-local-${modelName.replace(":", "-")}.md`);
  const reportPathJson = path.join(folderPath, `reporte-evaluacion-local-${modelName.replace(":", "-")}.json`);

  let mdContent = `# Reporte de Evaluación Local del Importador con IA${esVivo ? " (PROGRESO EN VIVO)" : ""}\n\n`;
  mdContent += `* **Última Actualización**: ${new Date().toLocaleString("es-CL")}\n`;
  mdContent += `* **Modelo Utilizado**: \`${modelName}\`\n`;
  mdContent += `* **Carpeta origen**: \`${folderPath}\`\n`;
  mdContent += `* **Total de planillas procesadas**: ${results.length}\n`;
  mdContent += `* **Duración total transcurrida**: ${(globalDuration / 60).toFixed(2)} minutos\n\n`;

  mdContent += `## Resumen del Tanteo\n\n`;
  mdContent += `| Estado | Cantidad | Porcentaje |\n`;
  mdContent += `| --- | --- | --- |\n`;
  mdContent += `| 🟢 Éxito (Sin errores bloqueantes) | ${exitos} | ${((exitos / results.length) * 100).toFixed(1)}% |\n`;
  mdContent += `| 🔴 Con Errores Bloqueantes (Fallo) | ${fallos} | ${((fallos / results.length) * 100).toFixed(1)}% |\n`;
  mdContent += `| 💥 Error del Sistema (Crash) | ${erroresSistema} | ${((erroresSistema / results.length) * 100).toFixed(1)}% |\n`;
  mdContent += `| ⏭️  Descartado (No es planilla de cobro) | ${descartados} | ${((descartados / results.length) * 100).toFixed(1)}% |\n\n`;

  mdContent += `## Detalle de Archivos\n\n`;
  mdContent += `| Archivo | Estado | Tiempo | Confianza IA | Confianza Calc | Unidades | Periodos | Errores / Excepciones |\n`;
  mdContent += `| --- | --- | --- | --- | --- | --- | --- | --- |\n`;

  for (const r of results) {
    const icon = r.status === "EXITO" ? "🟢" : r.status === "FALLO" ? "🔴" : r.status === "DESCARTADO" ? "⏭️" : "💥";
    const errorsList = r.errores.join("<br>");
    mdContent += `| ${r.filename} | ${icon} ${r.status} | ${r.timeSeconds}s | ${r.confianzaIA} | ${r.confianzaCalculada} | ${r.unidadesCount} | ${r.periodosCount} | ${errorsList || "(ninguno)"} |\n`;
  }

  fs.writeFileSync(reportPathMd, mdContent);
  fs.writeFileSync(reportPathJson, JSON.stringify(results, null, 2));
}

async function main() {
  const folderPath = process.argv[2];
  const modelName = process.argv[3] || DEFAULT_MODEL;

  if (!folderPath) {
    console.error("❌ Error: Debes especificar la ruta de la carpeta con las planillas Excel.");
    console.log("\nUso:");
    console.log("  npx ts-node scripts/evaluar-importador-local.ts <carpeta-con-planillas> [modelo-ollama]");
    console.log("\nEjemplo:");
    console.log(`  npx ts-node scripts/evaluar-importador-local.ts data/muestras ${DEFAULT_MODEL}`);
    process.exit(1);
  }

  if (!fs.existsSync(folderPath) || !fs.statSync(folderPath).isDirectory()) {
    console.error(`❌ Error: La ruta "${folderPath}" no existe o no es una carpeta.`);
    process.exit(1);
  }

  // 1) Verificar que Ollama esté corriendo
  try {
    const listRes = await fetch(`${OLLAMA_URL}/api/tags`);
    if (!listRes.ok) throw new Error(`HTTP ${listRes.status}`);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("\n❌ Error: No se pudo conectar con Ollama.");
    console.error("Asegúrate de tener Ollama activo en segundo plano antes de correr la evaluación.");
    console.error(`Detalle: ${msg}`);
    process.exit(1);
  }

  // 2) Configurar el cliente local de Ollama a través de Vercel AI SDK (OpenAI compatibility)
  const localOllama = createOpenAI({
    baseURL: `${OLLAMA_URL}/v1`,
    apiKey: "ollama",
  });
  const model = localOllama.chat(modelName);

  // 3) Buscar archivos de Excel recursivamente
  const filesToProcess = getExcelFilesRecursive(folderPath);

  if (filesToProcess.length === 0) {
    console.log(`⚠️  No se encontraron planillas Excel (.xls, .xlsx, .xlsb) en la carpeta "${folderPath}".`);
    process.exit(0);
  }

  console.log("================================================================================");
  console.log(`🚀 INICIANDO EVALUACIÓN DE IMPORTADOR CON IA LOCAL`);
  console.log(`   Carpeta:      ${folderPath}`);
  console.log(`   Modelo:       ${modelName}`);
  console.log(`   Archivos:     ${filesToProcess.length}`);
  console.log("================================================================================");

  // Intentar cargar progreso previo para continuar evaluación
  const reportPathJson = path.join(folderPath, `reporte-evaluacion-local-${modelName.replace(":", "-")}.json`);
  let results: FileResult[] = [];
  if (fs.existsSync(reportPathJson)) {
    try {
      results = JSON.parse(fs.readFileSync(reportPathJson, "utf-8"));
      console.log(`ℹ️  Cargados ${results.length} resultados previos del reporte JSON. Continuando...`);
    } catch {
      console.log("⚠️  No se pudo leer el reporte JSON previo, iniciando desde cero.");
    }
  }

  const globalStartTime = Date.now();

  for (let i = 0; i < filesToProcess.length; i++) {
    const filePath = filesToProcess[i];
    const filename = path.relative(folderPath, filePath);

    // Saltar archivo si ya fue procesado en la corrida previa
    if (results.some((r) => r.filename === filename)) {
      console.log(`\n[${i + 1}/${filesToProcess.length}] Saltando "${filename}" (ya evaluado previamente).`);
      continue;
    }

    console.log(`\n[${i + 1}/${filesToProcess.length}] Procesando "${filename}"...`);

    const fileStartTime = Date.now();
    let status: "EXITO" | "FALLO" | "ERROR_SISTEMA" | "DESCARTADO" = "EXITO";
    let propuesta: PropuestaImportacion | null = null;
    let errores: string[] = [];
    let advertencias: string[] = [];
    let confianzaIA = 0;
    let confianzaCalculada = 0;
    let unidadesCount = 0;
    let periodosCount = 0;

    try {
      const buffer = fs.readFileSync(filePath);

      // Triage determinístico rápido: evitar procesar archivos que no son planillas de cobros
      const libro = XLSX.read(buffer, { type: "buffer" });
      const nombreSospechoso = /gasto|cuota|prorrateo|egres|cobro|liquidaci/i.test(path.basename(filePath));
      let tieneTotales = false;
      for (const nombre of libro.SheetNames) {
        const total = detectarTotalDeclaradoEnHoja(libro.Sheets[nombre]);
        if (total !== null) {
          tieneTotales = true;
          break;
        }
      }

      if (!nombreSospechoso && !tieneTotales) {
        status = "DESCARTADO";
      } else {
        propuesta = await interpretarExcel(buffer, { modelOverride: model });

        if (!propuesta) {
          status = "ERROR_SISTEMA";
          errores.push("La IA no devolvió ningún resultado.");
        } else {
          confianzaIA = propuesta.confianza ?? 0;
          unidadesCount = propuesta.unidades?.length ?? 0;
          periodosCount = propuesta.periodos?.length ?? 0;
          advertencias = propuesta.advertencias ?? [];

          // Validaciones internas del importador
          const evaluacion = evaluarPropuestaImportacion(propuesta);
          const validacion = validarPeriodosImportacion(propuesta);
          confianzaCalculada = validacion.confianzaCalculada;

          // Juntar errores
          errores = [...evaluacion.errores, ...validacion.erroresBloqueantes];
          advertencias = [...advertencias, ...validacion.advertencias];

          if (errores.length > 0) {
            status = "FALLO";
          }
        }
      }
    } catch (error: unknown) {
      status = "ERROR_SISTEMA";
      const errMsg = error instanceof Error ? error.message : String(error);
      errores.push(`Excepción de ejecución: ${errMsg}`);
    }

    const duration = (Date.now() - fileStartTime) / 1000;
    console.log(`   Resultado:    ${status === "EXITO" ? "🟢 ÉXITO" : status === "FALLO" ? "🔴 CON ERRORES" : status === "DESCARTADO" ? "⏭️ DESCARTADO" : "💥 ERROR DE EJECUCIÓN"}`);
    console.log(`   Tiempo:       ${duration.toFixed(1)}s`);
    if (propuesta && status !== "DESCARTADO") {
      console.log(`   Confianza:    IA: ${confianzaIA} | Calc: ${confianzaCalculada}`);
      console.log(`   Extracción:   ${unidadesCount} unidades | ${periodosCount} periodos`);
    }
    if (errores.length > 0) {
      console.log(`   Errores (${errores.length}):`);
      errores.slice(0, 3).forEach((e) => console.log(`     - ${e}`));
      if (errores.length > 3) console.log(`     - ... y ${errores.length - 3} errores más.`);
    }

    results.push({
      filename,
      status,
      timeSeconds: Number(duration.toFixed(2)),
      confianzaIA,
      confianzaCalculada,
      unidadesCount,
      periodosCount,
      errores,
      advertencias,
    });

    // Guardar reportes en tiempo real (progreso en vivo)
    escribirReportes(results, globalStartTime, folderPath, modelName, true);
  }

  // 4) Generar reportes finales
  const globalDuration = (Date.now() - globalStartTime) / 1000;
  const exitos = results.filter((r) => r.status === "EXITO").length;
  const fallos = results.filter((r) => r.status === "FALLO").length;
  const erroresSistema = results.filter((r) => r.status === "ERROR_SISTEMA").length;
  const descartados = results.filter((r) => r.status === "DESCARTADO").length;

  console.log("\n================================================================================");
  console.log("📊 RESULTADOS FINALES DE LA EVALUACIÓN");
  console.log(`   Tiempo total:  ${(globalDuration / 60).toFixed(2)} minutos`);
  console.log(`   Exitosos:      🟢 ${exitos} / ${results.length}`);
  console.log(`   Con errores:   🔴 ${fallos} / ${results.length}`);
  console.log(`   Errados/Crash: 💥 ${erroresSistema} / ${results.length}`);
  console.log(`   Descartados:   ⏭️  ${descartados} / ${results.length}`);
  console.log("================================================================================");

  escribirReportes(results, globalStartTime, folderPath, modelName, false);

  const finalReportPathMd = path.join(folderPath, `reporte-evaluacion-local-${modelName.replace(":", "-")}.md`);
  const finalReportPathJson = path.join(folderPath, `reporte-evaluacion-local-${modelName.replace(":", "-")}.json`);
  console.log(`\n📝 Reporte Markdown final guardado en: ${finalReportPathMd}`);
  console.log(`📝 Reporte JSON final guardado en: ${finalReportPathJson}`);
}

main().catch((err) => {
  console.error("Error crítico en el hilo principal:", err);
  process.exit(1);
});
