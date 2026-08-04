import assert from "node:assert/strict";
import test from "node:test";
import { derivarCoeficientes } from "../src/lib/ia-import";
import { ESCALA_COEFICIENTE, valorAPorcentaje } from "../src/lib/calculo";

test("derivarCoeficientes: todas las unidades con % explícito, se usa tal cual", () => {
  const mapa = derivarCoeficientes([
    { numero: "101", coeficientePct: 60, montoHistorico: null },
    { numero: "102", coeficientePct: 40, montoHistorico: null },
  ]);
  assert.ok(mapa);
  assert.equal(valorAPorcentaje(mapa!.get("101")!), 60);
  assert.equal(valorAPorcentaje(mapa!.get("102")!), 40);
});

test("derivarCoeficientes: ninguna unidad con % explícito, se deriva 100% desde montoHistorico", () => {
  const mapa = derivarCoeficientes([
    { numero: "101", coeficientePct: null, montoHistorico: 100_000 },
    { numero: "102", coeficientePct: null, montoHistorico: 300_000 },
  ]);
  assert.ok(mapa);
  assert.equal(valorAPorcentaje(mapa!.get("101")!), 25);
  assert.equal(valorAPorcentaje(mapa!.get("102")!), 75);
});

test("derivarCoeficientes: caso mixto conserva el % explícito de las unidades que lo traen (bug real encontrado en auditoría)", () => {
  // 10 unidades: 4 con % explícito (juntas suman 40%), 3 con solo monto histórico, 3 sin ningún dato.
  const unidades = [
    { numero: "A", coeficientePct: 10, montoHistorico: null },
    { numero: "B", coeficientePct: 10, montoHistorico: null },
    { numero: "C", coeficientePct: 10, montoHistorico: null },
    { numero: "D", coeficientePct: 10, montoHistorico: null },
    { numero: "E", coeficientePct: null, montoHistorico: 100_000 },
    { numero: "F", coeficientePct: null, montoHistorico: 200_000 },
    { numero: "G", coeficientePct: null, montoHistorico: 300_000 },
    { numero: "H", coeficientePct: null, montoHistorico: null },
    { numero: "I", coeficientePct: null, montoHistorico: null },
    { numero: "J", coeficientePct: null, montoHistorico: null },
  ];

  const mapa = derivarCoeficientes(unidades);
  assert.ok(mapa);

  // Las 4 unidades con % explícito NO se pierden — antes del fix quedaban totalmente fuera del mapa.
  for (const numero of ["A", "B", "C", "D"]) {
    assert.equal(valorAPorcentaje(mapa!.get(numero)!), 10, `unidad ${numero} debía conservar su 10% explícito`);
  }

  // Las 3 con monto histórico se reparten el 60% restante (100% - 40% explícito), proporcional
  // a su monto: E=100k, F=200k, G=300k de un total de 600k -> E=10%, F=20%, G=30%.
  assert.equal(valorAPorcentaje(mapa!.get("E")!), 10);
  assert.equal(valorAPorcentaje(mapa!.get("F")!), 20);
  assert.equal(valorAPorcentaje(mapa!.get("G")!), 30);

  // Las 3 unidades sin ningún dato quedan fuera del mapa (comportamiento esperado: el llamador
  // avisa "unidad sin coeficiente" para esquemas PORCENTAJE).
  assert.equal(mapa!.has("H"), false);
  assert.equal(mapa!.has("I"), false);
  assert.equal(mapa!.has("J"), false);

  // El mapa entero no debe superar el 100% (permitiendo redondeo de +-unos pocos valores mínimos).
  const sumaTotal = [...mapa!.values()].reduce((s, v) => s + v, 0);
  assert.ok(sumaTotal <= ESCALA_COEFICIENTE + 10, `la suma total (${sumaTotal}) no debería superar ~100%`);
});

test("derivarCoeficientes: % explícito ya suma 100%, unidades con solo monto histórico no reciben nada (no queda % libre)", () => {
  const mapa = derivarCoeficientes([
    { numero: "A", coeficientePct: 60, montoHistorico: null },
    { numero: "B", coeficientePct: 40, montoHistorico: null },
    { numero: "C", coeficientePct: null, montoHistorico: 500_000 },
  ]);
  assert.ok(mapa);
  assert.equal(valorAPorcentaje(mapa!.get("A")!), 60);
  assert.equal(valorAPorcentaje(mapa!.get("B")!), 40);
  assert.equal(mapa!.has("C"), false);
});

test("derivarCoeficientes: sin ningún dato en ninguna unidad devuelve null", () => {
  const mapa = derivarCoeficientes([
    { numero: "A", coeficientePct: null, montoHistorico: null },
    { numero: "B", coeficientePct: null, montoHistorico: 0 },
  ]);
  assert.equal(mapa, null);
});
