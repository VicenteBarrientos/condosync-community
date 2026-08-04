import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";

dotenv.config();
dotenv.config({ path: ".env.local", override: true });

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL. Copia .env.example a .env antes de sembrar.");

let databaseUrl: URL;
try {
  databaseUrl = new URL(url);
} catch {
  throw new Error("DATABASE_URL no es una URL PostgreSQL válida.");
}

for (const parametro of ["host", "hostaddr", "service"]) {
  if (databaseUrl.searchParams.has(parametro)) {
    throw new Error(`Seed cancelado: DATABASE_URL no puede sobrescribir ${parametro} por query string.`);
  }
}

const HOSTS_LOCALES = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
if (!HOSTS_LOCALES.has(databaseUrl.hostname)) {
  throw new Error(
    `Seed cancelado: solo se permite una base local y DATABASE_URL apunta a ${databaseUrl.hostname}.`
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaPg(new Pool({ connectionString: url })),
} as ConstructorParameters<typeof PrismaClient>[0]);

// Vencimiento simulado: día 10 del mes siguiente al período facturado.
function vencimiento(anio: number, mes: number) {
  return new Date(Date.UTC(anio, mes, 10));
}

async function main() {
  let user = await prisma.user.findUnique({ where: { email: "admin.demo@example.com" } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        name: "Admin Demo",
        email: "admin.demo@example.com",
        phone: "+56000000000",
      },
    });
    console.log(`✓ Creado usuario demo: ${user.email}`);
  } else {
    console.log(`✓ Usuario encontrado: ${user.email}`);
  }

  // Idempotente y acotado: limpia solo edificios marcados como demo de este usuario sintético.
  // Se borran los cobros primero porque
  // Cobro.unidad usa onDelete RESTRICT y bloquearía la cascada al borrar el condominio.
  await prisma.cobro.deleteMany({
    where: { unidad: { condominio: { userId: user.id, esDemo: true } } },
  });
  const borrados = await prisma.condominio.deleteMany({
    where: { userId: user.id, esDemo: true },
  });
  if (borrados.count > 0) console.log(`✓ Limpiados ${borrados.count} edificios demo anteriores`);

  // Edificio 1 — con datos bancarios completos
  const edificio1 = await prisma.condominio.create({
    data: {
      nombre: "Edificio Los Robles",
      direccion: "Av. Ejemplo 1234",
      comuna: "Osorno",
      region: "Los Lagos",
      banco: "Banco Ejemplo",
      tipoCuenta: "Cuenta Corriente",
      numeroCuenta: "000000000",
      nombreTitular: "Comunidad Edificio Los Robles",
      rutTitular: "00.000.000-0",
      esDemo: true,
      userId: user.id,
      unidades: {
        create: [
          { numero: "101", piso: 1, metrosCuadrados: 55, residente: { create: { nombre: "María González", email: "maria.gonzalez@example.com", telefono: "+56000000001" } } },
          { numero: "102", piso: 1, metrosCuadrados: 55, residente: { create: { nombre: "Juan Pérez", email: "juan.perez@example.com", telefono: "+56000000002" } } },
          { numero: "201", piso: 2, metrosCuadrados: 62, residente: { create: { nombre: "Ana Torres", email: "ana.torres@example.com", telefono: "+56000000003" } } },
          { numero: "202", piso: 2, metrosCuadrados: 62, residente: { create: { nombre: "Carlos Muñoz", telefono: "+56000000004" } } },
          { numero: "301", piso: 3, metrosCuadrados: 70 },
          { numero: "302", piso: 3, metrosCuadrados: 70, residente: { create: { nombre: "Sofía Vega", email: "sofia.vega@example.com", telefono: "+56000000005" } } },
        ],
      },
    },
    include: { unidades: true },
  });

  // Edificio 2 — condominio de casas, sin datos bancarios (para probar el aviso incompleto)
  const edificio2 = await prisma.condominio.create({
    data: {
      nombre: "Condominio Las Higueras",
      direccion: "Calle Ejemplo 567",
      comuna: "Osorno",
      region: "Los Lagos",
      esDemo: true,
      userId: user.id,
      unidades: {
        create: [
          { numero: "Casa 1", residente: { create: { nombre: "Pedro Soto", telefono: "+56000000006" } } },
          { numero: "Casa 2", residente: { create: { nombre: "Luisa Ramos", email: "luisa.ramos@example.com", telefono: "+56000000007" } } },
          { numero: "Casa 3" },
        ],
      },
    },
    include: { unidades: true },
  });

  console.log(`✓ Edificio: ${edificio1.nombre} (${edificio1.unidades.length} unidades)`);
  console.log(`✓ Edificio: ${edificio2.nombre} (${edificio2.unidades.length} unidades)`);

  // Gasto común del mes en curso — vencimiento hace 3 días para que los pendientes salgan como morosos.
  const vencidoReciente = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
  await prisma.gastoComun.create({
    data: {
      mes: 7,
      anio: 2026,
      montoTotal: 270000,
      descripcion: "Gastos comunes julio 2026",
      fechaVencimiento: vencidoReciente,
      condominioId: edificio1.id,
      cobros: {
        create: edificio1.unidades.map((u, i) => ({
          monto: 45000,
          unidadId: u.id,
          estado: i < 3 ? "PAGADO" : "PENDIENTE",
          fechaPago: i < 3 ? new Date(Date.UTC(2026, 6, 5)) : null,
        })),
      },
    },
  });

  // Gasto común de junio 2026 para edificio 1 — todos pagados
  await prisma.gastoComun.create({
    data: {
      mes: 6,
      anio: 2026,
      montoTotal: 258000,
      descripcion: "Gastos comunes junio 2026",
      fechaVencimiento: vencimiento(2026, 6),
      condominioId: edificio1.id,
      cobros: {
        create: edificio1.unidades.map((u) => ({
          monto: 43000,
          unidadId: u.id,
          estado: "PAGADO",
          fechaPago: new Date(Date.UTC(2026, 5, 8)),
        })),
      },
    },
  });

  console.log(`✓ Gasto común julio 2026 (3 pagados, 3 morosos) y junio 2026 (todos pagados)`);
  console.log("\n🎉 Demo listo. Abre http://localhost:3001");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
