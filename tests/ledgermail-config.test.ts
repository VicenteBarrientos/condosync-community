import assert from "node:assert/strict";
import test from "node:test";
import { condominioIdPorCuentaVinculada, cuentaLedgerMailVinculada } from "../src/lib/ledgermail-config";

const bindings = JSON.stringify({ "condominio-a": "12.345-6", "condominio-b": "987654" });

test("LedgerMail solo habilita una cuenta vinculada por el operador y visible en el condominio", () => {
  assert.equal(cuentaLedgerMailVinculada(bindings, "condominio-a", "123456"), "123456");
  assert.equal(cuentaLedgerMailVinculada(bindings, "condominio-a", "999999"), null);
  assert.equal(cuentaLedgerMailVinculada(bindings, "condominio-inexistente", "123456"), null);
});

test("LedgerMail resuelve una cuenta vinculada a un único condominio", () => {
  assert.equal(condominioIdPorCuentaVinculada(bindings, "12 345-6"), "condominio-a");
  const duplicada = JSON.stringify({ "condominio-a": "123456", "condominio-b": "123456" });
  assert.equal(condominioIdPorCuentaVinculada(duplicada, "123456"), null);
});

test("LedgerMail falla cerrado ante configuración ausente o inválida", () => {
  assert.equal(condominioIdPorCuentaVinculada(undefined, "123456"), null);
  assert.equal(condominioIdPorCuentaVinculada("{no-json", "123456"), null);
});
