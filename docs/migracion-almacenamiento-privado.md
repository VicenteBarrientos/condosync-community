# Migración a almacenamiento privado

Una instalación nueva guarda comprobantes, firmas y colillas fuera de `public/`. En Vercel debe usar un Blob Store **privado** y su `BLOB_READ_WRITE_TOKEN`. Cambiar el código no revoca las URLs públicas creadas por versiones anteriores.

## Antes de actualizar una instalación existente

1. Respalda la base y el inventario del Blob Store actual.
2. Provisiona un Blob Store privado separado y prueba el token en un entorno no productivo.
3. Inventaría `Comprobante.url`, `User.firmaUrl` y los archivos de `public/uploads`.
4. Copia cada objeto al store privado con un nombre aleatorio, valida sus magic bytes y actualiza la referencia de base de datos a la ref opaca nueva.
5. Verifica la descarga mediante `/api/comprobantes/:id` y `/api/firmas/:userId` con usuarios autorizados y no autorizados.
6. Recién entonces elimina el objeto público original. Comprueba desde una sesión anónima que su URL antigua ya no responde.
7. Si existen firmas WebP antiguas, conviértelas o vuelve a subirlas como PNG/JPEG; la interfaz las muestra, pero las colillas PDF no incrustan WebP.
8. Configura `COLILLA_SHARE_SECRET` y `CRON_SECRET`. El cron de `vercel.json` elimina diariamente las colillas compartidas que vencieron.

No mezcles el token del store público antiguo con las escrituras privadas nuevas. Haz la migración por lotes idempotentes y conserva un registro privado de objetos copiados, verificados y revocados.

## Instalaciones nuevas

- Local: `CONDOSYNC_STORAGE_DRIVER=local`; los objetos quedan en `.data/blobs`, ignorado por Git.
- Vercel: `CONDOSYNC_STORAGE_DRIVER=vercel` y un token de Blob privado.
- Nunca sirvas boletas desde `public/` ni guardes URLs directas en componentes cliente.
