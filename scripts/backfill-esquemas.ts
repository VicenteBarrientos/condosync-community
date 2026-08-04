// Migración de datos post-schema "gastos_comunes_reales":
// 1. A cada Condominio existente sin esquema default le crea un EsquemaCoeficiente
//    "General" con coeficientes iguales (100% / n° unidades), para que la cuota plana
//    actual quede representada en el nuevo modelo sin cambiar ningún monto.
// 2. A los Cobros legacy (montoCuota=0) les copia monto → montoCuota, así el desglose
//    nuevo (cuota + fondo + saldo + interés = total) es consistente también hacia atrás.
// Idempotente: se puede correr más de una vez sin duplicar nada.
import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import * as dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const adapter = new PrismaNeon({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter } as ConstructorParameters<typeof PrismaClient>[0]);

// 100% en la escala de Coeficiente.valor (millonésimas de porcentaje).
const ESCALA = 100_000_000;

async function main() {
  const condominios = await prisma.condominio.findMany({
    include: {
      unidades: { select: { id: true }, orderBy: { createdAt: "asc" } },
      esquemasCoeficiente: { where: { esDefault: true }, select: { id: true } },
    },
  });

  let creados = 0;
  for (const condo of condominios) {
    if (condo.esquemasCoeficiente.length > 0) continue; // ya migrado
    if (condo.unidades.length === 0) continue; // sin unidades no hay qué repartir

    // Reparto equitativo exacto: los primeros `resto` reciben 1 millonésima extra
    // para que la suma dé exactamente 100%.
    const n = condo.unidades.length;
    const base = Math.floor(ESCALA / n);
    const resto = ESCALA - base * n;

    await prisma.esquemaCoeficiente.create({
      data: {
        nombre: "General",
        modo: "PORCENTAJE",
        esDefault: true,
        condominioId: condo.id,
        coeficientes: {
          create: condo.unidades.map((u, i) => ({
            unidadId: u.id,
            valor: base + (i < resto ? 1 : 0),
          })),
        },
      },
    });
    creados += 1;
    console.log(`✓ ${condo.nombre}: esquema "General" equitativo para ${n} unidades.`);
  }

  const actualizados = await prisma.$executeRaw`
    UPDATE "Cobro" SET "montoCuota" = "monto"
    WHERE "montoCuota" = 0 AND "montoFondo" = 0 AND "saldoAnterior" = 0 AND "interes" = 0
  `;

  console.log(`Listo: ${creados} esquema(s) creados, ${actualizados} cobro(s) legacy con desglose backfilled.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
