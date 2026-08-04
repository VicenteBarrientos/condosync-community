# Modelo de cálculo de gastos comunes

CondoSync distribuye partidas mensuales entre unidades mediante uno o más esquemas de coeficientes. Todos los montos persistidos son enteros en pesos chilenos (CLP).

## Fórmula

```text
cuota_base(unidad)    = Σ(partida.monto × coeficiente de la unidad)
fondo_reserva(unidad) = cuota_base × porcentaje, o monto fijo por unidad
saldo_anterior        = último cobro pendiente de períodos anteriores
interés               = saldo_anterior × tasa de mora, solo si venció
total                 = cuota_base + fondo_reserva + saldo_anterior + interés
```

Una partida puede usar el esquema general o uno específico, por ejemplo para distribuir consumo de agua. Los porcentajes se almacenan como enteros en millonésimas de punto porcentual; `4_200_000` representa `4,2 %`.

El cálculo interno conserva decimales y `redondearDesglose()` convierte cada componente a `Int` CLP al persistir. El total guardado siempre se recompone desde esos enteros:

```text
monto = montoCuota + montoFondo + saldoAnterior + interes
```

## Regresiones públicas

`npm run verificar:formula` ejecuta dos casos completamente sintéticos:

- dos esquemas, fondo de reserva porcentual, saldo anterior e interés;
- un esquema general con fondo fijo por unidad.

Los casos no contienen nombres, edificios ni montos de comunidades reales. Los fixtures con datos de clientes deben mantenerse fuera del repositorio público.

## Invariantes

- Nunca usar `Float` para dinero persistido.
- Los comprobantes cuelgan de `Partida`, no de `GastoComun`.
- La suma de coeficientes cercana a 100 % genera una advertencia si no cuadra; no bloquea automáticamente una importación.
- Cualquier cambio a `src/lib/calculo.ts` exige ejecutar `npm run verificar:formula` y documentar el resultado en el PR.
