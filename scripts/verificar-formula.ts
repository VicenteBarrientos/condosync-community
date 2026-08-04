// Verifica la fórmula de gastos comunes con casos sintéticos de regresión.
// No toca la base de datos ni contiene información de comunidades reales.
//
//   npx ts-node --skip-project scripts/verificar-formula.ts
import {
  calcularDesglose,
  redondearDesglose,
  porcentajeAValor,
  type EsquemaCalc,
} from "../src/lib/calculo";

let fallas = 0;

function check(nombre: string, obtenido: string, esperado: string) {
  const ok = obtenido === esperado;
  if (!ok) fallas += 1;
  console.log(`${ok ? "✓" : "✗"} ${nombre}: ${obtenido}${ok ? "" : ` (esperado ${esperado})`}`);
}

// --- Caso 1: dos esquemas, fondo porcentual, deuda e interés ---
{
  const U = "unidad-a";
  const esquemas: EsquemaCalc[] = [
    { id: "general", modo: "PORCENTAJE", esDefault: true, valores: new Map([[U, porcentajeAValor(3.5)]]) },
    { id: "agua", modo: "PORCENTAJE", esDefault: false, valores: new Map([[U, porcentajeAValor(4.2)]]) },
  ];
  const d = calcularDesglose({
    unidadId: U,
    partidas: [
      { monto: 1_000_000, esquemaId: "general" },
      { monto: 500_000, esquemaId: "agua" },
    ],
    esquemas,
    fondo: { modo: "PORCENTAJE", basisPoints: 1000 },
    saldoAnterior: 120_000,
    saldoVencido: true,
    tasaMoraBasisPoints: 103,
  });

  console.log("— Caso sintético A: fondo porcentual y mora —");
  check("Cuota base", d.cuotaBase.toFixed(2), "56000.00");
  check("Fondo de reserva 10%", d.fondoReserva.toFixed(2), "5600.00");
  check("Interés 1,03% sobre saldo", d.interes.toFixed(2), "1236.00");
  check("TOTAL", d.total.toFixed(2), "182836.00");
}

// --- Caso 2: fondo de reserva fijo ---
{
  const U = "unidad-b";
  const esquemas: EsquemaCalc[] = [
    { id: "general", modo: "PORCENTAJE", esDefault: true, valores: new Map([[U, porcentajeAValor(15)]]) },
    { id: "fondo", modo: "MONTO_FIJO", esDefault: false, valores: new Map([[U, 15_000]]) },
  ];
  const d = calcularDesglose({
    unidadId: U,
    partidas: [{ monto: 1_500_000, esquemaId: "general" }],
    esquemas,
    fondo: { modo: "MONTO_FIJO", esquemaId: "fondo" },
    saldoAnterior: 0,
    saldoVencido: false,
    tasaMoraBasisPoints: 103,
  });

  console.log("\n— Caso sintético B: fondo fijo —");
  check("Cuota base", d.cuotaBase.toFixed(2), "225000.00");
  check("Fondo fijo", d.fondoReserva.toFixed(2), "15000.00");
  check("TOTAL", d.total.toFixed(2), "240000.00");

  // Invariante de persistencia: el total Int es la suma exacta de las partes Int.
  const r = redondearDesglose(d);
  check(
    "Invariante Int (monto = cuota+fondo+saldo+interés)",
    String(r.monto === r.montoCuota + r.montoFondo + r.saldoAnterior + r.interes),
    "true"
  );
}

if (fallas > 0) {
  console.error(`\n${fallas} verificación(es) fallaron.`);
  process.exit(1);
}
console.log("\nFórmula verificada al peso con 2 regresiones sintéticas. ✓");
