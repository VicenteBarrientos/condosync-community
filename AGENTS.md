<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes. Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code and heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Proyecto

CondoSync es un SaaS open source de gastos comunes para comunidades y administradores de condominios en Chile.

Stack: Next.js 16 (App Router), TypeScript, Tailwind v4, Prisma 7, PostgreSQL y NextAuth v4.

## Invariantes

- El dinero persistido siempre es `Int` CLP; nunca `Float`.
- No cambies la fórmula de `src/lib/calculo.ts` sin ejecutar `npm run verificar:formula` y explicar el cambio en el PR.
- Los comprobantes y boletas pertenecen a `Partida`, no a `GastoComun`.
- No subas RUT, cuentas bancarias, planillas, correos, teléfonos, nombres de residentes ni datos de comunidades reales. Usa `example.com` y fixtures sintéticos.
- El modo demo no puede enviar correo/WhatsApp, crear pagos, llamar IA, consultar conciliación ni subir archivos externos.
- Toda consulta o mutación debe estar aislada por usuario, condominio o unidad según corresponda.
- Documenta y responde en español, con tono cercano y directo.

## Flujo de contribución

1. Revisa `git status --short --branch` antes de editar.
2. Trabaja en una rama propia; no sobrescribas cambios ajenos.
3. Mantén los cambios acotados y agrega pruebas para regresiones.
4. Antes de cerrar ejecuta `npm run lint`, `npm test`, `npm run verificar:formula` y `npm run build`.
5. Abre un PR a `main` y completa el checklist de privacidad y seguridad.

Los mantenedores coordinan tareas activas en `AGENT_HANDOFF.md`. Ese archivo nunca debe contener datos de producción, secretos o información personal.
