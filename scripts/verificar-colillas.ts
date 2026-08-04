/**
 * Verifica el exportador de colillas (spec sección 10):
 * - Los montos del PDF/libro coinciden con los Int guardados en Cobro.
 * - El libro combinado tiene una página por unidad.
 *
 *   npm run verificar:colillas
 */
import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { cargarColillasGastoComun } from "../src/lib/colilla-datos";
import { generarLibroColillasPdf } from "../src/lib/pdf-colilla";
import { PDFDocument } from "pdf-lib";

let fallas = 0;

function check(nombre: string, ok: boolean, detalle?: string) {
  if (!ok) fallas += 1;
  console.log(`${ok ? "✓" : "✗"} ${nombre}${detalle ? `: ${detalle}` : ""}`);
}

async function main() {
  const gasto = await prisma.gastoComun.findFirst({
    where: { condominio: { nombre: { contains: "Robles" } } },
    orderBy: [{ anio: "desc" }, { mes: "desc" }],
    include: {
      condominio: { select: { id: true, userId: true, nombre: true } },
      cobros: { select: { monto: true, unidadId: true } },
    },
  });

  if (!gasto) {
    console.error("✗ No hay gasto demo (Edificio Los Robles). Corre npm run seed primero.");
    process.exit(1);
  }

  const colillas = await cargarColillasGastoComun(
    gasto.id,
    gasto.condominio.id,
    gasto.condominio.userId
  );
  check("Carga de colillas", Boolean(colillas?.length), `${colillas?.length ?? 0} unidades`);

  if (!colillas?.length) {
    process.exit(1);
  }

  const sumaCobrosDb = gasto.cobros.reduce((s, c) => s + c.monto, 0);
  const sumaColillas = colillas.reduce((s, c) => s + c.cobro.monto, 0);
  check("Suma libro = suma cobros DB", sumaColillas === sumaCobrosDb, `${sumaColillas} vs ${sumaCobrosDb}`);

  const cobrosPorUnidad = new Map(
    (
      await prisma.cobro.findMany({
        where: { gastoComunId: gasto.id },
        include: { unidad: { select: { numero: true } } },
      })
    ).map((c) => [c.unidad.numero, c])
  );

  for (const col of colillas) {
    const cobro = cobrosPorUnidad.get(col.unidad.numero);
    if (!cobro) {
      check(`Cobro unidad ${col.unidad.numero}`, false, "no encontrado");
      continue;
    }
    const ok =
      cobro.monto === col.cobro.monto &&
      cobro.montoCuota === col.cobro.montoCuota &&
      cobro.montoFondo === col.cobro.montoFondo &&
      cobro.saldoAnterior === col.cobro.saldoAnterior &&
      cobro.interes === col.cobro.interes &&
      cobro.montoMultas === col.cobro.montoMultas;
    check(`Cuadre unidad ${col.unidad.numero}`, ok, formatCLP(col.cobro.monto));
  }

  const bytes = await generarLibroColillasPdf(colillas);
  check("Generación libro PDF", bytes.length > 1000, `${bytes.length} bytes`);

  const doc = await PDFDocument.load(bytes);
  check("Páginas del libro = unidades", doc.getPageCount() === colillas.length, `${doc.getPageCount()} páginas`);

  const bytesIndividual = await (await import("../src/lib/pdf-colilla")).generarColillaPdf(colillas[0]);
  check("Colilla individual", bytesIndividual.length > 500, `${bytesIndividual.length} bytes`);

  console.log(fallas === 0 ? "\n🎉 Verificación colillas OK" : `\n⚠️ ${fallas} falla(s)`);
  await prisma.$disconnect();
  process.exit(fallas === 0 ? 0 : 1);
}

function formatCLP(n: number): string {
  return new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 }).format(n);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});