# Contrato del webhook LedgerMail

`POST /api/webhooks/ledgermail` exige `X-LedgerMail-Token` y este payload JSON:

```json
{
  "transactionId": "txn_demo_0001",
  "amount": 50000,
  "currency": "CLP",
  "senderName": "PERSONA EJEMPLO",
  "receiverAccount": "000000000",
  "reference": "Gastos comunes agosto",
  "receivedAt": "2026-08-04T15:30:00Z"
}
```

`transactionId`, `amount`, `currency`, `senderName` y `receiverAccount` son obligatorios. `amount` es un entero CLP positivo. `reference` y `receivedAt` son opcionales.

La clave idempotente guardada es `LM-<transactionId>`; la glosa bancaria nunca se usa para deduplicar porque puede repetirse. `LEDGERMAIL_ACCOUNT_BINDINGS` vincula cada cuenta a un solo condominio mediante configuración del operador. El número de cuenta editable del condominio debe coincidir con ese binding, pero no constituye por sí solo una autorización.

Una carrera transitoria devuelve `503` con `Retry-After`; LedgerMail debe reintentar el mismo `transactionId`.

Los remitentes aprendidos se normalizan dentro de cada condominio. Si datos legacy producen más de una unidad para el mismo remitente normalizado, la conciliación automática falla de forma cerrada hasta que un administrador seleccione manualmente el cobro correcto; esa selección consolida el mapping.
