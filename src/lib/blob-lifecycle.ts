import { deleteStoredBlob } from "./blob";

/** Borra refs que ya no están en DB. Un fallo deja un huérfano recuperable y no rompe la operación. */
export async function eliminarBlobsHuerfanos(refs: Iterable<string>): Promise<void> {
  const unicas = [...new Set(refs)].filter(Boolean);
  const resultados = await Promise.allSettled(unicas.map((ref) => deleteStoredBlob(ref)));
  const fallidas = resultados.filter((resultado) => resultado.status === "rejected").length;
  if (fallidas > 0) console.error(`No se pudieron eliminar ${fallidas} blobs huérfanos.`);
}
