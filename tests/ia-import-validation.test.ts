import assert from "node:assert/strict";
import test from "node:test";
import { evaluarPropuestaImportacion, type PropuestaImportacion } from "../src/lib/ia-import";

function propuestaBase(overrides: Partial<PropuestaImportacion> = {}): PropuestaImportacion {
  return {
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
        residenteNombre: "Ana Pérez",
        residenteEmail: null,
        residenteTelefono: null,
        coeficientePct: 50,
        montoHistorico: null,
        estadoPago: "PAGADO",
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
    ...overrides,
  };
}

test("bloquea importaciones con confianza muy baja o unidades sin número", () => {
  const evaluacion = evaluarPropuestaImportacion(
    propuestaBase({
      confianza: 35,
      unidades: [
        {
          numero: "",
          piso: 1,
          residenteNombre: null,
          residenteEmail: null,
          residenteTelefono: null,
          coeficientePct: null,
          montoHistorico: null,
          estadoPago: null,
        },
      ],
    })
  );

  assert.equal(evaluacion.puedeConfirmar, false);
  assert.ok(evaluacion.errores.length > 0);
});

test("permite previsualizar con advertencias cuando la propuesta es razonable", () => {
  const evaluacion = evaluarPropuestaImportacion(propuestaBase({ advertencias: ["Se detectó un total que no cuadra"] }));

  assert.equal(evaluacion.puedeConfirmar, true);
  assert.ok(evaluacion.advertencias.length > 0);
});
