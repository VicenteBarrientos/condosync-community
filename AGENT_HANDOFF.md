# CondoSync — coordinación de agentes

Este archivo mantiene únicamente coordinación técnica de corta duración. No agregues datos personales, información de clientes, secretos, URLs de bases de datos ni detalles de producción.

## Estado actual

- La edición comunitaria está publicada en `VicenteBarrientos/condosync-community` con historial saneado.
- El repositorio operativo original permanece privado.
- No hubo deploy a producción. Antes de desplegar una instalación existente hay que aplicar las migraciones y completar la migración de archivos legacy descrita en `docs/migracion-almacenamiento-privado.md`.

## Quién está en qué

| Agente | Rama | Tarea | Desde |
|---|---|---|---|
| — | — | Sin asignaciones activas | — |

## Bitácora

Las entradas deben describir cambios, archivos, verificaciones y riesgos sin copiar logs ni datos de ambientes reales.

### 2026-08-04 — Codex — publicación open source saneada

- Cambios: documentación comunitaria y licencia AGPL-3.0-only; fixtures sintéticos; CI y dependencias reproducibles entre Windows/Linux; almacenamiento privado; aislamiento de LedgerMail; controles demo; rate limit persistente; canjes de acceso atómicos; migración de Next.js 16 de middleware a proxy.
- Archivos principales: `README.md`, `LICENSE`, `.github/`, `docs/`, `prisma/`, `src/app/api/`, `src/lib/`, `tests/` y configuración del proyecto.
- Verificación: `npm ci` aislado y `npm run check` exitosos (Prisma, lint, 52 pruebas, fórmula monetaria y build); `npm audit --audit-level=low` sin vulnerabilidades; tres revisiones estáticas finales sin bloqueadores P0/P1.
- Publicación/deploy: la edición comunitaria se publicó desde este árbol saneado, sin el historial operativo. No se desplegó a producción y el PR operativo permanece en borrador hasta coordinar las migraciones.
- Riesgos: instalaciones existentes pueden conservar URLs públicas legacy hasta ejecutar el runbook; LedgerMail requiere bindings de cuenta administrados por el operador; las dos migraciones nuevas deben aplicarse antes de habilitar autenticación o conciliación actualizadas.
