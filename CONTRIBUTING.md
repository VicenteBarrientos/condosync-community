# Contribuir a CondoSync

Gracias por ayudar. Antes de empezar, busca un issue existente o abre uno breve para cambios grandes.

## Desarrollo

1. Haz un fork y crea una rama descriptiva.
2. Copia `.env.example` a `.env` y usa solo datos sintéticos.
3. Agrega o actualiza pruebas.
4. Ejecuta `npm run check`.
5. Abre un PR pequeño, explica riesgos y completa el checklist.

## Reglas de dominio y privacidad

- Dinero persistido: siempre `Int` CLP.
- No cambies `src/lib/calculo.ts` sin ejecutar y documentar `npm run verificar:formula`.
- Comprobantes y boletas cuelgan de `Partida`.
- No adjuntes planillas, PDFs, capturas, logs o exports con datos reales.
- No uses nombres, RUT, cuentas, emails, teléfonos o direcciones de comunidades reales, aunque parezcan públicos.
- Prueba el aislamiento multi-tenant al tocar consultas, actions, webhooks o archivos.
- Mantén cualquier efecto externo bloqueado en modo demo.

## Commits y PRs

Usa mensajes claros, por ejemplo `fix: aislar conciliación por condominio`. No mezcles refactors sin relación con el cambio.

Al enviar una contribución declaras que tienes derecho a licenciarla bajo `AGPL-3.0-only`. El proyecto no exige un CLA actualmente.

## Cambios de esquema

Incluye una migración Prisma reversible en la medida de lo posible. Nunca pruebes migraciones comunitarias contra una base de producción. Documenta backfills, locks y compatibilidad de despliegue en el PR.
