import assert from "node:assert/strict";
import test from "node:test";
import { construirEmailCobroHtml } from "../src/lib/email-cobro-template";

const base = {
  tipo: "EMISION" as const,
  residenteNombre: "María González",
  condominioNombre: "Edificio Los Alerces",
  unidadNumero: "101",
  mes: 6,
  anio: 2026,
  monto: 229_314,
  fechaVencimiento: "2026-07-05T12:00:00.000Z",
  portalUrl: "https://www.condosync.cl/portal/login",
  mensaje: "Hola María\n\nAdjuntamos tu colilla.",
};

test("email de cobro incluye monto, contexto y CTA sin depender de imágenes", () => {
  const html = construirEmailCobroHtml(base);
  assert.match(html, /\$229\.314/);
  assert.match(html, /Junio 2026/);
  assert.match(html, /Unidad/);
  assert.match(html, /Ver estado de cuenta y pagar/);
  assert.match(html, /https:\/\/www\.condosync\.cl\/portal\/login/);
  assert.doesNotMatch(html, /<img/i);
});

test("email escapa datos editables y muestra transferencia solo cuando existe", () => {
  const html = construirEmailCobroHtml({
    ...base,
    residenteNombre: "<script>alert(1)</script>",
    mensaje: "Mensaje <b>editable</b>",
    banco: "Banco Estado",
    tipoCuenta: "Cuenta corriente",
    numeroCuenta: "123456",
    nombreTitular: "Comunidad Los Alerces",
    rutTitular: "00.000.000-0",
  });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Datos para transferir/);
  assert.match(html, /Cuenta corriente N° 123456/);
  assert.match(html, /Mensaje &lt;b&gt;editable&lt;\/b&gt;/);
});

test("recordatorio usa lenguaje de deuda pendiente", () => {
  const html = construirEmailCobroHtml({ ...base, tipo: "RECORDATORIO" });
  assert.match(html, /Recordatorio de pago/);
  assert.match(html, /Pago pendiente/);
  assert.match(html, />Venció</);
});
