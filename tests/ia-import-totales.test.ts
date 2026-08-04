import assert from "node:assert/strict";
import test from "node:test";
import {
  completarTotalesFaltantes,
  limpiarTotalesDuplicadosPorHoja,
  type PeriodoGastoInterpretado,
} from "../src/lib/ia-import";

/**
 * Caso real: un kárdex/cartola de UNA sola unidad con una fila por mes (cargo del mes) y una
 * fila "Total" al final que suma TODOS los meses. El modelo a veces copia ese total global
 * como si fuera el totalDeclarado de cada mes individual, rompiendo la conciliación
 * (total vs. partidas) — ver bitácora del triage con Ollama.
 */
function periodo(overrides: Partial<PeriodoGastoInterpretado>): PeriodoGastoInterpretado {
  return { mes: 1, anio: 2024, hojaOrigen: "Cartola de pagos", totalDeclarado: null, partidas: [], ...overrides };
}

test("limpiarTotalesDuplicadosPorHoja anula el total repetido en varios periodos de la misma hoja", () => {
  const periodos = [
    periodo({ mes: 5, anio: 2020, totalDeclarado: 90679 }),
    periodo({ mes: 4, anio: 2020, totalDeclarado: 90679 }),
    periodo({ mes: 3, anio: 2020, totalDeclarado: 90679 }),
  ];

  const advertencias = limpiarTotalesDuplicadosPorHoja(periodos);

  assert.ok(periodos.every((p) => p.totalDeclarado === null));
  assert.equal(advertencias.length, 3);
});

test("limpiarTotalesDuplicadosPorHoja no toca totales distintos entre sí ni de hojas distintas", () => {
  const periodos = [
    periodo({ mes: 5, anio: 2020, hojaOrigen: "may20", totalDeclarado: 90679 }),
    periodo({ mes: 4, anio: 2020, hojaOrigen: "abr20", totalDeclarado: 90679 }), // coincide, pero es OTRA hoja
    periodo({ mes: 3, anio: 2020, hojaOrigen: "may20", totalDeclarado: 42851 }), // misma hoja que el primero, monto distinto
  ];

  const advertencias = limpiarTotalesDuplicadosPorHoja(periodos);

  assert.equal(periodos[0].totalDeclarado, 90679);
  assert.equal(periodos[1].totalDeclarado, 90679);
  assert.equal(periodos[2].totalDeclarado, 42851);
  assert.equal(advertencias.length, 0);
});

test("completarTotalesFaltantes solo rellena cuando la hoja aporta un único periodo", () => {
  const unSoloPeriodo = [periodo({ mes: 6, anio: 2024, hojaOrigen: "jun24", totalDeclarado: null })];
  const advertencias = completarTotalesFaltantes(unSoloPeriodo, { jun24: 500000 });

  assert.equal(unSoloPeriodo[0].totalDeclarado, 500000);
  assert.equal(advertencias.length, 1);
});

test("completarTotalesFaltantes NO rellena cuando varios periodos comparten la misma hoja (kárdex multi-mes)", () => {
  const variosPeriodos = [
    periodo({ mes: 5, anio: 2020, hojaOrigen: "Cartola de pagos", totalDeclarado: null }),
    periodo({ mes: 4, anio: 2020, hojaOrigen: "Cartola de pagos", totalDeclarado: null }),
  ];
  const advertencias = completarTotalesFaltantes(variosPeriodos, { "Cartola de pagos": 90679 });

  assert.ok(variosPeriodos.every((p) => p.totalDeclarado === null));
  assert.equal(advertencias.length, 0);
});

test("completarTotalesFaltantes rellena aunque el modelo devuelva hojaOrigen con espacios/mayúsculas distintas al nombre real (bug real encontrado en auditoría)", () => {
  const unSoloPeriodo = [periodo({ mes: 6, anio: 2026, hojaOrigen: "Jun26 ", totalDeclarado: null })];
  const advertencias = completarTotalesFaltantes(unSoloPeriodo, { jun26: 500000 });

  assert.equal(unSoloPeriodo[0].totalDeclarado, 500000);
  assert.equal(advertencias.length, 1);
});

test("limpiarTotalesDuplicadosPorHoja NO anula un total legítimo y distinto solo porque otros 2 periodos de la misma hoja coincidieron entre sí (bug real encontrado en auditoría)", () => {
  const periodos = [
    periodo({ mes: 1, anio: 2024, hojaOrigen: "kardex", totalDeclarado: 500000 }),
    periodo({ mes: 2, anio: 2024, hojaOrigen: "kardex", totalDeclarado: 500000 }), // coincide con el anterior: sospechoso
    periodo({ mes: 3, anio: 2024, hojaOrigen: "kardex", totalDeclarado: 700000 }), // NO coincide con nada: legítimo
  ];

  const advertencias = limpiarTotalesDuplicadosPorHoja(periodos);

  assert.equal(periodos[0].totalDeclarado, null);
  assert.equal(periodos[1].totalDeclarado, null);
  assert.equal(periodos[2].totalDeclarado, 700000, "el total legítimo y distinto no debía anularse");
  assert.equal(advertencias.length, 2);
});

test("limpiarTotalesDuplicadosPorHoja detecta el duplicado aunque hojaOrigen venga con espacios/mayúsculas distintas entre periodos de la misma hoja", () => {
  const periodos = [
    periodo({ mes: 5, anio: 2020, hojaOrigen: "May20", totalDeclarado: 90679 }),
    periodo({ mes: 4, anio: 2020, hojaOrigen: " may20", totalDeclarado: 90679 }),
  ];

  const advertencias = limpiarTotalesDuplicadosPorHoja(periodos);

  assert.ok(periodos.every((p) => p.totalDeclarado === null));
  assert.equal(advertencias.length, 2);
});
