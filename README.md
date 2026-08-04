# CondoSync

CondoSync es una aplicación web open source para administrar gastos comunes de condominios en Chile. Incluye un panel para administradores, portal de residentes, cálculo por coeficientes, colillas PDF, avisos, conciliación bancaria e importación asistida.

> Estado: beta. Revisa las integraciones y controles de acceso antes de usar datos reales. Los fixtures públicos son sintéticos.

## Funcionalidades

- Gastos comunes itemizados por `Partida` y distribución por uno o más esquemas de coeficientes.
- Fondo de reserva porcentual o fijo, arrastre de deuda e interés de mora.
- Cobros, estado de cuenta y portal separado para residentes.
- Colillas individuales, libro PDF, impresión y checklist de entrega.
- Avisos por email y preparación de mensajes de WhatsApp.
- Pagos opcionales con Webpay y Mercado Pago.
- Importación de planillas con validaciones determinísticas y asistencia de IA opcional.
- Conciliación bancaria opcional mediante LedgerMail, aislada por cuenta de destino y condominio.
- Demo editable con datos sintéticos y efectos externos desactivados.

## Requisitos

- Node.js 24 LTS
- npm 11
- Docker Desktop o PostgreSQL 15+

## Inicio rápido

```bash
git clone https://github.com/VicenteBarrientos/condosync-community.git
cd condosync-community
cp .env.example .env
docker compose up -d --wait
npm ci
npx prisma migrate dev
npm run seed
npm run dev
```

Abre [http://localhost:3001](http://localhost:3001). En Windows PowerShell puedes reemplazar `cp` por `Copy-Item`.

El seed público aborta antes de conectarse si `DATABASE_URL` no apunta a `localhost`, `127.0.0.1` o `::1`.

## Configuración

La configuración mínima local requiere `DATABASE_URL`, `DIRECT_URL`, `NEXTAUTH_URL` y `NEXTAUTH_SECRET`. Google OAuth, email, Blob, pagos, IA y LedgerMail son opcionales; sus variables están documentadas en [.env.example](.env.example).

Si autohospedas detrás de un proxy, deja `AUTH_TRUST_PROXY_HEADERS=false` salvo que el proxy sobrescriba la cabecera configurada en `AUTH_CLIENT_IP_HEADER`. Vercel habilita este origen confiable automáticamente. El rate limit por correo sigue activo aunque no se use una IP confiable.

Nunca subas `.env`, planillas, RUT, cuentas bancarias, nombres, correos, teléfonos ni archivos de residentes. Usa dominios `example.com` y datos inventados en tests, issues y PRs.

## Comandos

```bash
npm run dev                 # Next.js en el puerto 3001
npm run lint                # ESLint
npm test                    # pruebas Node/TypeScript
npm run verificar:formula  # regresiones monetarias sintéticas
npm run build               # build de producción
npm run check               # todas las verificaciones anteriores
```

## Arquitectura

- `src/app`: rutas App Router y endpoints.
- `src/lib`: dominio, autenticación e integraciones.
- `prisma/schema.prisma`: modelo de datos PostgreSQL.
- `src/lib/calculo.ts`: motor financiero puro y protegido por regresiones.
- `docs/modelo-calculo.md`: fórmula, redondeo e invariantes.
- `docs/migracion-almacenamiento-privado.md`: migración obligatoria desde archivos públicos legacy.
- `docs/ledgermail.md`: contrato seguro de conciliación bancaria.

Invariantes centrales:

- El dinero persistido siempre es `Int` CLP.
- Los comprobantes pertenecen a `Partida`, no a `GastoComun`.
- Toda operación se aísla por usuario, condominio o unidad.
- La demo no produce efectos externos ni costos.

## Contribuir y obtener ayuda

Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir un PR. Los bugs y propuestas van en GitHub Issues; el soporte de instalación está descrito en [SUPPORT.md](SUPPORT.md). Las vulnerabilidades se reportan de forma privada siguiendo [SECURITY.md](SECURITY.md).

## Licencia

El código se distribuye bajo [GNU Affero General Public License v3.0 only](LICENSE). Si ejecutas una versión modificada para usuarios a través de una red, debes ofrecerles el código fuente correspondiente según la sección 13 de la AGPL.

El nombre y los elementos de marca se rigen además por [TRADEMARKS.md](TRADEMARKS.md).
