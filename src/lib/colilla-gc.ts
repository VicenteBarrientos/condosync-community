import { deletePrivatePathname, listPrivatePathnames } from "./blob";

const PATRON_COLILLA = /^colillas\/(\d+)\/[0-9a-f-]{36}\.pdf$/i;

/** Elimina colillas compartidas cuyo vencimiento ya pasó. Las fallidas quedan para el próximo ciclo. */
export async function limpiarColillasExpiradas(nowSeconds = Math.floor(Date.now() / 1000)) {
  const pathnames = await listPrivatePathnames("colillas");
  let eliminadas = 0;
  let fallidas = 0;
  for (const pathname of pathnames) {
    const match = pathname.match(PATRON_COLILLA);
    if (!match || Number(match[1]) > nowSeconds) continue;
    try {
      await deletePrivatePathname(pathname);
      eliminadas += 1;
    } catch {
      fallidas += 1;
    }
  }
  return { revisadas: pathnames.length, eliminadas, fallidas };
}
