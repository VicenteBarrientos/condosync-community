/**
 * Genera 1 página de colilla demo a PDF + PNG para revisión visual.
 *   npx ts-node --skip-project --compiler-options "{\"module\":\"commonjs\",\"esModuleInterop\":true,\"moduleResolution\":\"node\"}" scripts/preview-colilla-png.ts
 */
import "dotenv/config";
import fs from "fs";
import path from "path";
import { prisma } from "../src/lib/prisma";
import { cargarColillasGastoComun } from "../src/lib/colilla-datos";
import { generarColillaPdf } from "../src/lib/pdf-colilla";

async function main() {
  const outDir = path.join(process.cwd(), "tmp-colilla-preview");
  fs.mkdirSync(outDir, { recursive: true });

  const gasto = await prisma.gastoComun.findFirst({
    where: { condominio: { nombre: { contains: "Robles" } } },
    orderBy: [{ anio: "desc" }, { mes: "desc" }],
    include: { condominio: { select: { id: true, userId: true } } },
  });
  if (!gasto) throw new Error("No hay gasto demo Los Robles");

  const colillas = await cargarColillasGastoComun(
    gasto.id,
    gasto.condominio.id,
    gasto.condominio.userId
  );
  if (!colillas?.length) throw new Error("Sin colillas");

  const col = { ...colillas[0], linkPagoQr: colillas[0].linkPagoQr ?? "https://www.condosync.cl/portal" };
  const bytes = await generarColillaPdf(col);
  const pdfPath = path.join(outDir, "colilla-preview.pdf");
  fs.writeFileSync(pdfPath, bytes);
  console.log("PDF:", pdfPath, bytes.length, "bytes");

  // Dynamic import: pdf-to-img is ESM
  const { pdf } = await import("pdf-to-img");
  const document = await pdf(pdfPath, { scale: 2 });
  let i = 0;
  for await (const image of document) {
    i += 1;
    const pngPath = path.join(outDir, `colilla-page-${i}.png`);
    fs.writeFileSync(pngPath, image);
    console.log("PNG:", pngPath);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
