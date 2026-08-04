// Fuerza el re-seed de la cuenta demo (borra sus datos y vuelve a sembrar el edificio con su
// historia) y resume lo que quedó sembrado, para revisar de un vistazo que la demo se vea real.
//
//   npx ts-node --skip-project --compiler-options "{\"module\":\"commonjs\",\"esModuleInterop\":true}" scripts/reseed-demo.ts
import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

const clp = (n: number) => `$${n.toLocaleString("es-CL")}`;

async function main() {
  // Imports dinámicos para que dotenv corra antes de que src/lib/prisma valide DATABASE_URL.
  const { prisma } = await import("../src/lib/prisma");
  const demo = await import("../src/lib/demo");
  const { valorAPorcentaje } = await import("../src/lib/calculo");

  const user = await prisma.user.findUnique({ where: { email: demo.DEMO_EMAIL } });
  if (user) {
    // Cobro.unidad es onDelete RESTRICT: borrar cobros antes que los condominios.
    await prisma.cobro.deleteMany({ where: { unidad: { condominio: { userId: user.id } } } });
    await prisma.condominio.deleteMany({ where: { userId: user.id } });
    console.log("Datos demo anteriores borrados.");
  }

  const t0 = Date.now();
  await demo.ensureDemoUserWithData();
  const ms = Date.now() - t0;

  const u = await prisma.user.findUniqueOrThrow({ where: { email: demo.DEMO_EMAIL } });
  const condos = await prisma.condominio.findMany({
    where: { userId: u.id },
    include: {
      _count: { select: { unidades: true, comunicados: true, votaciones: true, espaciosComunes: true } },
      esquemasCoeficiente: { include: { coeficientes: true } },
      gastosCom: {
        orderBy: [{ anio: "asc" }, { mes: "asc" }],
        include: { cobros: true, partidas: true },
      },
    },
    orderBy: { nombre: "asc" },
  });

  for (const c of condos) {
    console.log(`\n${c.nombre} — ${c.direccion}, ${c.comuna} (esDemo=${c.esDemo})`);
    console.log(
      `  ${c._count.unidades} unidades · ${c.gastosCom.length} meses · ` +
        `fondo ${c.fondoReservaModo === "PORCENTAJE" ? `${(c.fondoReservaValor ?? 0) / 100}%` : c.fondoReservaModo} · ` +
        `mora ${c.tasaMoraBasisPoints / 100}%`
    );

    for (const e of c.esquemasCoeficiente) {
      const suma = e.coeficientes.reduce((s, x) => s + x.valor, 0);
      const pct = valorAPorcentaje(suma);
      console.log(
        `  esquema "${e.nombre}"${e.esDefault ? " (default)" : ""}: ${e.coeficientes.length} coeficientes, ` +
          `suman ${pct.toFixed(4)}%${Math.abs(pct - 100) < 0.0001 ? " ✓" : " ⚠ NO CUADRA"}`
      );
    }

    console.log("\n  Mes        Total gasto   Partidas   Cuotas emitidas   Impagos   Deuda arrastrada");
    for (const g of c.gastosCom) {
      const emitido = g.cobros.reduce((s, x) => s + x.monto, 0);
      const impagos = g.cobros.filter((x) => x.estado === "PENDIENTE");
      const arrastre = g.cobros.reduce((s, x) => s + x.saldoAnterior + x.interes, 0);
      console.log(
        `  ${g.anio}-${String(g.mes).padStart(2, "0")}   ` +
          `${clp(g.montoTotal ?? 0).padStart(11)}   ` +
          `${String(g.partidas.length).padStart(8)}   ` +
          `${clp(emitido).padStart(15)}   ` +
          `${String(impagos.length).padStart(7)}   ` +
          `${arrastre > 0 ? clp(arrastre) : "—"}`
      );
    }

    // La foto que más importa: el moroso crónico y cómo le crece la deuda.
    const ultimo = c.gastosCom[c.gastosCom.length - 1];
    const conDeuda = ultimo.cobros
      .filter((x) => x.estado === "PENDIENTE" && x.saldoAnterior > 0)
      .sort((a, b) => b.monto - a.monto);
    if (conDeuda.length > 0) {
      const unidades = await prisma.unidad.findMany({
        where: { id: { in: conDeuda.map((x) => x.unidadId) } },
        select: { id: true, numero: true },
      });
      const num = new Map(unidades.map((x) => [x.id, x.numero]));
      console.log("\n  Deuda al último mes (unidad · cuota + fondo + arrastre + interés + multas = total):");
      for (const x of conDeuda) {
        console.log(
          `    ${(num.get(x.unidadId) ?? "?").padEnd(4)} ${clp(x.montoCuota)} + ${clp(x.montoFondo)} + ` +
            `${clp(x.saldoAnterior)} + ${clp(x.interes)} + ${clp(x.montoMultas)} = ${clp(x.monto)}`
        );
      }
    }

    const [reservas, solicitudes, multas, avisos, votos] = await Promise.all([
      prisma.reserva.groupBy({ by: ["estado"], where: { unidad: { condominioId: c.id } }, _count: true }),
      prisma.solicitud.groupBy({ by: ["estado"], where: { unidad: { condominioId: c.id } }, _count: true }),
      prisma.multa.groupBy({ by: ["estado"], where: { unidad: { condominioId: c.id } }, _count: true }),
      prisma.aviso.groupBy({ by: ["estado"], where: { cobro: { unidad: { condominioId: c.id } } }, _count: true }),
      prisma.voto.count({ where: { votacion: { condominioId: c.id } } }),
    ]);
    const resumen = (rows: { estado: string; _count: number }[]) =>
      rows.map((r) => `${r._count} ${r.estado.toLowerCase()}`).join(", ") || "—";

    console.log(
      `\n  Espacios comunes: ${c._count.espaciosComunes} · reservas: ${resumen(reservas as never)}` +
        `\n  Votaciones: ${c._count.votaciones} (${votos} votos) · comunicados: ${c._count.comunicados}` +
        `\n  Solicitudes: ${resumen(solicitudes as never)}` +
        `\n  Multas: ${resumen(multas as never)} · avisos: ${resumen(avisos as never)}`
    );
  }

  console.log(`\nSiembra completa en ${(ms / 1000).toFixed(1)}s.`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
