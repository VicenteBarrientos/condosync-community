import assert from "node:assert/strict";
import test from "node:test";
import { actualizarPartidaEnPeriodo, actualizarUnidadEnPropuesta } from "../src/lib/importer-state";

const propuestaBase: import("../src/lib/ia-import").PropuestaImportacion = {
  confianza: 80,
  advertencias: [],
  edificio: {
    nombre: "Edificio Test",
    direccion: null,
    comuna: null,
    banco: null,
    tipoCuenta: null,
    numeroCuenta: null,
    nombreTitular: null,
    rutTitular: null,
  },
  unidades: [
    {
      numero: "101",
      piso: 1,
      residenteNombre: "Ana",
      residenteEmail: null,
      residenteTelefono: null,
      coeficientePct: 50,
      montoHistorico: null,
      estadoPago: "PAGADO" as const,
    },
  ],
  periodos: [
    {
      mes: 7,
      anio: 2026,
      partidas: [{ categoria: "CONSUMO", descripcion: "Luz", monto: 100000 }],
    },
  ],
  partidas: [{ categoria: "CONSUMO", descripcion: "Luz", monto: 100000 }],
  mes: 7,
  anio: 2026,
  fondoReservaPct: null,
  fechaVencimientoDia: 5,
};

test("actualiza una unidad en la propuesta", () => {
  const actualizada = actualizarUnidadEnPropuesta(propuestaBase, 0, { numero: "202", residenteNombre: "Carlos" });

  assert.equal(actualizada.unidades[0].numero, "202");
  assert.equal(actualizada.unidades[0].residenteNombre, "Carlos");
});

test("actualiza una partida dentro de un periodo", () => {
  const actualizada = actualizarPartidaEnPeriodo(propuestaBase, 0, 0, { descripcion: "Agua", monto: 75000 });

  assert.equal(actualizada.periodos[0].partidas[0].descripcion, "Agua");
  assert.equal(actualizada.periodos[0].partidas[0].monto, 75000);
});
