import assert from "node:assert/strict";
import { validarPeriodosImportacion } from "../src/lib/ia-import-periodos";
import type { PropuestaImportacion } from "../src/lib/ia-import";

const partida = { categoria: "ADMINISTRACION" as const, descripcion: "Administracion", monto: 1000 };

function propuesta(periodos: PropuestaImportacion["periodos"]): PropuestaImportacion {
  return {
    confianza: 80,
    advertencias: [],
    edificio: {
      nombre: null,
      direccion: null,
      comuna: null,
      banco: null,
      tipoCuenta: null,
      numeroCuenta: null,
      nombreTitular: null,
      rutTitular: null,
    },
    unidades: [],
    periodos,
    partidas: [],
    mes: null,
    anio: null,
    fondoReservaPct: null,
    fechaVencimientoDia: null,
  };
}

const duplicada = validarPeriodosImportacion(
  propuesta([
    { mes: 4, anio: 2026, partidas: [partida] },
    { mes: 4, anio: 2026, partidas: [partida] },
  ])
);
assert.equal(duplicada.periodos.length, 2);
assert.equal(duplicada.erroresBloqueantes.length, 1);
assert.match(duplicada.erroresBloqueantes[0], /dos periodos marcados como 4\/2026/);

const corregida = validarPeriodosImportacion(
  propuesta([
    { mes: 4, anio: 2026, partidas: [partida] },
    { mes: 5, anio: 2026, partidas: [partida] },
  ])
);
assert.equal(corregida.periodos.length, 2);
assert.deepEqual(corregida.erroresBloqueantes, []);

const corregidaPorHoja = validarPeriodosImportacion(
  propuesta([
    { mes: 4, anio: 2026, hojaOrigen: "abril26", totalDeclarado: null, partidas: [partida] },
    { mes: 4, anio: 2026, hojaOrigen: "may26", totalDeclarado: null, partidas: [partida] },
  ])
);
assert.equal(corregidaPorHoja.periodos[1].mes, 5);
assert.equal(corregidaPorHoja.periodos[1].anio, 2026);
assert.equal(corregidaPorHoja.correcciones.length, 1);
assert.deepEqual(corregidaPorHoja.erroresBloqueantes, []);

const duplicadaExcluida = validarPeriodosImportacion(
  propuesta([
    { mes: 4, anio: 2026, partidas: [partida] },
    { mes: 4, anio: 2026, partidas: [] },
  ])
);
assert.equal(duplicadaExcluida.periodos.length, 1);
assert.deepEqual(duplicadaExcluida.erroresBloqueantes, []);

const invalida = validarPeriodosImportacion(propuesta([{ mes: 0, anio: 2026, partidas: [partida] }]));
assert.equal(invalida.erroresBloqueantes.length, 1);
assert.match(invalida.erroresBloqueantes[0], /mes\/año válido/);

const totalNoCuadra = validarPeriodosImportacion(
  propuesta([{ mes: 6, anio: 2026, hojaOrigen: "jun26", totalDeclarado: 2000, partidas: [partida] }])
);
assert.equal(totalNoCuadra.erroresBloqueantes.length, 1);
assert.match(totalNoCuadra.erroresBloqueantes[0], /total declarado/);

const conCoeficientes = propuesta([{ mes: 6, anio: 2026, hojaOrigen: "jun26", totalDeclarado: null, partidas: [partida] }]);
conCoeficientes.unidades = [
  { numero: "101", piso: 1, residenteNombre: "A", residenteEmail: null, residenteTelefono: null, coeficientePct: 60, montoHistorico: null, estadoPago: null },
  { numero: "102", piso: 1, residenteNombre: "B", residenteEmail: null, residenteTelefono: null, coeficientePct: 30, montoHistorico: null, estadoPago: null },
];
const coefNoCuadra = validarPeriodosImportacion(conCoeficientes);
assert.equal(coefNoCuadra.erroresBloqueantes.length, 1);
assert.match(coefNoCuadra.erroresBloqueantes[0], /coeficientes/);

console.log("verificar-ia-import-periodos: ok");
