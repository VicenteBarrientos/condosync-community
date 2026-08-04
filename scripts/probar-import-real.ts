import fs from "node:fs";
import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { interpretarExcel, evaluarPropuestaImportacion } from "../src/lib/ia-import";
import { validarPeriodosImportacion } from "../src/lib/ia-import-periodos";

async function main() {
  const ruta = process.argv[2];
  if (!ruta) {
    console.error("Uso: ts-node scripts/probar-import-real.ts <ruta-al-excel>");
    process.exit(1);
  }
  const buffer = fs.readFileSync(ruta);

  console.log(`Interpretando "${ruta}" (${(buffer.length / 1024).toFixed(0)} KB) con Claude...`);
  const propuesta = await interpretarExcel(buffer);

  const validacion = validarPeriodosImportacion(propuesta);
  const evaluacion = evaluarPropuestaImportacion(propuesta);

  const confianzaEfectiva = Math.min(propuesta.confianza ?? 0, validacion.confianzaCalculada);

  console.log("\n=== RESULTADO ===");
  console.log(`Confianza IA: ${propuesta.confianza} | Confianza calculada: ${validacion.confianzaCalculada} | Efectiva: ${confianzaEfectiva}`);
  console.log(`Unidades: ${propuesta.unidades?.length ?? 0} | Periodos: ${propuesta.periodos?.length ?? 0}`);

  console.log("\n--- Errores bloqueantes (evaluarPropuestaImportacion) ---");
  console.log(evaluacion.errores.length ? evaluacion.errores.join("\n") : "(ninguno)");

  console.log("\n--- Errores bloqueantes (validarPeriodosImportacion) ---");
  console.log(validacion.erroresBloqueantes.length ? validacion.erroresBloqueantes.join("\n") : "(ninguno)");

  console.log("\n--- Correcciones ---");
  console.log(validacion.correcciones.length ? validacion.correcciones.join("\n") : "(ninguna)");

  console.log("\n--- Advertencias de la IA ---");
  console.log((propuesta.advertencias ?? []).join("\n"));

  console.log("\n--- Advertencias de validación ---");
  console.log(validacion.advertencias.join("\n"));

  console.log("\n--- Esquemas de reparto ---");
  if (!propuesta.esquemas || propuesta.esquemas.length === 0) {
    console.log("(ninguno — condominio de un solo esquema, usa coeficientePct por unidad)");
  } else {
    for (const esquema of propuesta.esquemas) {
      const suma = esquema.coeficientes.reduce((s, c) => s + (Number.isFinite(c.pct) ? c.pct : 0), 0);
      console.log(
        `"${esquema.nombre}"${esquema.esDefault ? " (default)" : ""}: ${esquema.coeficientes.length} unidades, suma=${suma.toFixed(2)}%`
      );
    }
  }

  console.log("\n--- Periodos (mes/anio, totalDeclarado, suma partidas, diferencia) ---");
  for (const p of validacion.periodos) {
    const sumaPartidas = p.partidas.reduce((s, x) => s + (Number.isFinite(x.monto) ? Math.round(x.monto) : 0), 0);
    const diff = p.totalDeclarado != null ? Math.round(p.totalDeclarado) - sumaPartidas : null;
    console.log(
      `${p.mes}/${p.anio} (${p.hojaOrigen ?? "?"}): declarado=${p.totalDeclarado ?? "null"} partidas=${sumaPartidas} diff=${diff ?? "-"}`
    );
    for (const part of p.partidas) {
      console.log(`    [${part.categoria}]${part.esquema ? ` (${part.esquema})` : ""} ${part.descripcion}: ${Math.round(part.monto)}`);
    }
  }

  console.log(`\nfondoReservaPct: ${propuesta.fondoReservaPct}`);

  fs.writeFileSync(
    "scripts/.probar-import-real.output.json",
    JSON.stringify({ propuesta, validacion, evaluacion }, null, 2)
  );
  console.log("\nJSON completo en scripts/.probar-import-real.output.json");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
