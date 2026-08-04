import assert from "node:assert/strict";
import test from "node:test";
import {
  montoCoincide,
  normalizarIdTransaccionLedgerMail,
  referenciaLedgerMail,
  resolverToleranciaMontoClp,
  reconciliarNotificacionLedgerMail,
  type DependenciasReconciliacion,
  type MapeoUnidad,
  type CobroPendiente,
} from "../src/lib/ledgermail-webhook";

const mapeoBase: MapeoUnidad = {
  unidadId: "unidad-1",
  numeroUnidad: "A101",
  condominioId: "condominio-1",
};

const cobroBase: CobroPendiente = {
  id: "cobro-1",
  monto: 50000,
  gastoComunId: "gasto-1",
  mes: 7,
  anio: 2026,
};

const cuentaDestino = "12.345-6";

function depsBase(overrides: Partial<DependenciasReconciliacion> = {}): DependenciasReconciliacion {
  return {
    buscarCobroYaReconciliadoPorReferencia: async () => null,
    buscarMapeoPorSender: async () => mapeoBase,
    buscarCobroPendienteMasAntiguo: async () => cobroBase,
    marcarCobroPagado: async () => true,
    ...overrides,
  };
}

test("montoCoincide: dentro de la tolerancia", () => {
  assert.equal(montoCoincide(50000, 50000, 100), true);
  assert.equal(montoCoincide(50050, 50000, 100), true);
  assert.equal(montoCoincide(49950, 50000, 100), true);
});

test("montoCoincide: fuera de la tolerancia", () => {
  assert.equal(montoCoincide(50101, 50000, 100), false);
  assert.equal(montoCoincide(40000, 50000, 100), false);
});

test("resolverToleranciaMontoClp: usa el default si el env no está seteado o es inválido", () => {
  assert.equal(resolverToleranciaMontoClp(undefined), 100);
  assert.equal(resolverToleranciaMontoClp("no-es-numero"), 100);
  assert.equal(resolverToleranciaMontoClp("-5"), 100);
});

test("resolverToleranciaMontoClp: respeta el override por env", () => {
  assert.equal(resolverToleranciaMontoClp("0"), 0);
  assert.equal(resolverToleranciaMontoClp("500"), 500);
});

test("reconciliación feliz: monto dentro de tolerancia marca el cobro como pagado", async () => {
  let marcado: unknown = null;
  const deps = depsBase({
    marcarCobroPagado: async (cobroId, datos) => {
      marcado = { cobroId, datos };
      return true;
    },
  });

  const resultado = await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Juan Perez", receiverAccount: cuentaDestino, transactionId: "txn-happy", reference: "TEF-123" },
    deps,
    100
  );

  assert.equal(resultado.tipo, "reconciliado");
  if (resultado.tipo === "reconciliado") {
    assert.equal(resultado.cobroId, "cobro-1");
    assert.equal(resultado.unidadId, "unidad-1");
    assert.equal(resultado.condominioId, "condominio-1");
    assert.equal(resultado.gastoComunId, "gasto-1");
  }
  assert.ok(marcado, "marcarCobroPagado debió ser llamado");
});

test("monto no coincide: no marca el cobro como pagado", async () => {
  let seLlamoMarcar = false;
  const deps = depsBase({
    marcarCobroPagado: async () => {
      seLlamoMarcar = true;
      return true;
    },
  });

  // Cobro espera 50000, transferencia real de 45000, tolerancia de 100 -> no coincide.
  const resultado = await reconciliarNotificacionLedgerMail(
    { amount: 45000, senderName: "Juan Perez", receiverAccount: cuentaDestino, transactionId: "txn-mismatch", reference: "TEF-456" },
    deps,
    100
  );

  assert.equal(resultado.tipo, "monto_no_coincide");
  if (resultado.tipo === "monto_no_coincide") {
    assert.equal(resultado.cobroId, "cobro-1");
    assert.equal(resultado.montoEsperado, 50000);
    assert.equal(resultado.montoRecibido, 45000);
  }
  assert.equal(seLlamoMarcar, false, "no debe marcar como pagado si el monto no coincide");
});

test("referencia duplicada: entrega repetida del mismo webhook se ignora sin tocar el resto", async () => {
  let seLlamoMapeo = false;
  let seLlamoMarcar = false;
  const deps = depsBase({
    buscarCobroYaReconciliadoPorReferencia: async (ref, condominioId) => {
      assert.equal(ref, "LM-txn-duplicate");
      assert.equal(condominioId, "condominio-1");
      return { id: "cobro-ya-pagado" };
    },
    buscarMapeoPorSender: async () => {
      seLlamoMapeo = true;
      return mapeoBase;
    },
    marcarCobroPagado: async () => {
      seLlamoMarcar = true;
      return true;
    },
  });

  const resultado = await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Juan Perez", receiverAccount: cuentaDestino, transactionId: "txn-duplicate", reference: "TEF-789" },
    deps,
    100
  );

  assert.equal(resultado.tipo, "referencia_duplicada");
  if (resultado.tipo === "referencia_duplicada") {
    assert.equal(resultado.cobroId, "cobro-ya-pagado");
  }
  assert.equal(seLlamoMapeo, true, "debe resolver primero el condominio de la cuenta destino");
  assert.equal(seLlamoMarcar, false, "no debe volver a marcar como pagado");
});

test("carrera perdida: dos transferencias reales casi simultáneas no pisan el mismo cobro", async () => {
  const deps = depsBase({
    marcarCobroPagado: async () => false, // otro request ya lo dejó en PAGADO primero
  });

  const resultado = await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Juan Perez", receiverAccount: cuentaDestino, transactionId: "txn-race", reference: "TEF-race" },
    deps,
    100
  );

  assert.equal(resultado.tipo, "carrera_perdida");
  if (resultado.tipo === "carrera_perdida") {
    assert.equal(resultado.cobroId, "cobro-1");
  }
});

test("sin mapeo: sender no reconocido no rompe ni marca nada", async () => {
  const deps = depsBase({ buscarMapeoPorSender: async () => null });

  const resultado = await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Desconocido SPA", receiverAccount: cuentaDestino, transactionId: "txn-unknown", reference: "TEF-x" },
    deps,
    100
  );

  assert.equal(resultado.tipo, "sin_mapeo");
});

test("sin reference: la referencia sintética es estable, no basada en Date.now() (bug real encontrado en auditoría)", async () => {
  let referenciaGuardada: string | null = null;
  const deps = depsBase({
    marcarCobroPagado: async (_cobroId, datos) => {
      referenciaGuardada = datos.referenciaPago;
      return true;
    },
  });

  await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Juan Perez", receiverAccount: cuentaDestino, transactionId: "txn-no-ref", reference: null, receivedAt: "2026-07-01T10:00:00Z" },
    deps,
    100
  );

  assert.equal(referenciaGuardada, "LM-txn-no-ref");
});

test("sin reference: un reintento del mismo evento (mismo sender+monto+receivedAt) se detecta como duplicado", async () => {
  // Simula que el primer intento ya dejó guardada la referencia sintética en el Cobro.
  const referenciaYaGuardada = "LM-txn-retry";
  let seLlamoMarcar = false;
  const deps = depsBase({
    buscarCobroYaReconciliadoPorReferencia: async (ref) =>
      ref === referenciaYaGuardada ? { id: "cobro-ya-pagado" } : null,
    marcarCobroPagado: async () => {
      seLlamoMarcar = true;
      return true;
    },
  });

  const resultado = await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Juan Perez", receiverAccount: cuentaDestino, transactionId: "txn-retry", reference: null, receivedAt: "2026-07-01T10:00:00Z" },
    deps,
    100
  );

  assert.equal(resultado.tipo, "referencia_duplicada");
  assert.equal(seLlamoMarcar, false, "el reintento sin reference no debe volver a marcar el cobro como pagado");
});

test("sin cobros pendientes: unidad al día no marca nada", async () => {
  const deps = depsBase({ buscarCobroPendienteMasAntiguo: async () => null });

  const resultado = await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Juan Perez", receiverAccount: cuentaDestino, transactionId: "txn-no-pending", reference: "TEF-y" },
    deps,
    100
  );

  assert.equal(resultado.tipo, "sin_cobros_pendientes");
  if (resultado.tipo === "sin_cobros_pendientes") {
    assert.equal(resultado.unidadId, "unidad-1");
  }
});

test("sin cuenta destino: falla cerrado antes de consultar datos", async () => {
  let consultoMapeo = false;
  const deps = depsBase({
    buscarMapeoPorSender: async () => {
      consultoMapeo = true;
      return mapeoBase;
    },
  });

  const resultado = await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Juan Perez", receiverAccount: "", transactionId: "txn-no-account", reference: "TEF-z" },
    deps,
    100
  );

  assert.equal(resultado.tipo, "sin_cuenta_destino");
  assert.equal(consultoMapeo, false);
});

test("la misma referencia se consulta dentro del condominio resuelto", async () => {
  let alcance: { reference: string; condominioId: string } | null = null;
  const deps = depsBase({
    buscarCobroYaReconciliadoPorReferencia: async (reference, condominioId) => {
      alcance = { reference, condominioId };
      return null;
    },
  });

  await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Juan Perez", receiverAccount: cuentaDestino, transactionId: "txn-scope", reference: "REF-COMPARTIDA" },
    deps,
    100
  );

  assert.deepEqual(alcance, { reference: "LM-txn-scope", condominioId: "condominio-1" });
});

test("dos transferencias con la misma glosa conservan IDs idempotentes distintos", async () => {
  const referencias: string[] = [];
  const deps = depsBase({
    buscarCobroYaReconciliadoPorReferencia: async (reference) => {
      referencias.push(reference);
      return null;
    },
  });

  await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Juan Perez", receiverAccount: cuentaDestino, transactionId: "txn-a", reference: "Gastos comunes" },
    deps
  );
  await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Juan Perez", receiverAccount: cuentaDestino, transactionId: "txn-b", reference: "Gastos comunes" },
    deps
  );

  assert.deepEqual(referencias, ["LM-txn-a", "LM-txn-b"]);
});

test("ID de transacción vacío falla cerrado", async () => {
  const resultado = await reconciliarNotificacionLedgerMail(
    { amount: 50000, senderName: "Juan Perez", receiverAccount: cuentaDestino, transactionId: "   " },
    depsBase()
  );
  assert.equal(resultado.tipo, "sin_mapeo");
});

test("ID LedgerMail usa la misma clave canónica para espacios y valores largos", () => {
  const largo = `  ${"x".repeat(250)}  `;
  assert.equal(normalizarIdTransaccionLedgerMail(largo), "x".repeat(200));
  assert.equal(referenciaLedgerMail(largo), `LM-${"x".repeat(200)}`);
});
