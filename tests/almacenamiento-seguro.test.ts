import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { detectarTipoArchivo, esArchivoExcel, nombreArchivoSeguro } from "../src/lib/archivo-magic";
import { deleteStoredBlob, listPrivatePathnames, putPrivate, readStoredBlob, validarBlobPathname } from "../src/lib/blob";
import { ipDesdeHeaders } from "../src/lib/auth-rate-limit";
import { firmarTokenColilla, pathnameColilla, verificarTokenColilla, type ClaimsColilla } from "../src/lib/colilla-storage";
import { urlWebpayPermitida } from "../src/lib/webpay";

test("detecta magic bytes y no confía en la extensión", () => {
  assert.deepEqual(detectarTipoArchivo(Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d])), {
    mime: "application/pdf",
    extension: "pdf",
  });
  assert.deepEqual(
    detectarTipoArchivo(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    { mime: "image/png", extension: "png" }
  );
  assert.deepEqual(detectarTipoArchivo(Uint8Array.from([0xff, 0xd8, 0xff, 0x00])), {
    mime: "image/jpeg",
    extension: "jpg",
  });
  assert.deepEqual(detectarTipoArchivo(new TextEncoder().encode("RIFF0000WEBP")), {
    mime: "image/webp",
    extension: "webp",
  });
  assert.equal(detectarTipoArchivo(new TextEncoder().encode("factura.pdf")), null);
});

test("reconoce contenedores Excel por firma y rechaza texto renombrado", () => {
  assert.equal(esArchivoExcel(Uint8Array.from([0x50, 0x4b, 0x03, 0x04])), true);
  assert.equal(esArchivoExcel(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])), true);
  assert.equal(esArchivoExcel(new TextEncoder().encode("<html>no es xlsx</html>")), false);
});

test("sanea nombres de descarga", () => {
  assert.equal(nombreArchivoSeguro("../boleta\r\n.pdf"), ".._boleta__.pdf");
});

test("rechaza traversal en pathnames privados", () => {
  assert.equal(validarBlobPathname("boletas/condo/archivo.pdf"), "boletas/condo/archivo.pdf");
  assert.throws(() => validarBlobPathname("../secreto"));
  assert.throws(() => validarBlobPathname("boletas//archivo.pdf"));
  assert.throws(() => validarBlobPathname("C:\\datos\\archivo.pdf"));
});

test("token de colilla válido, alterado y expirado", () => {
  const claims: ClaimsColilla = {
    v: 1,
    cobroId: "cobro-1",
    gastoId: "gasto-1",
    unidadId: "unidad-1",
    condominioId: "condo-1",
    archivoId: "00000000-0000-4000-8000-000000000001",
    exp: 2_000,
  };
  const token = firmarTokenColilla(claims, "secreto-de-prueba");
  assert.deepEqual(verificarTokenColilla(token, "secreto-de-prueba", 1_000), claims);
  assert.equal(verificarTokenColilla(`${token}x`, "secreto-de-prueba", 1_000), null);
  assert.equal(verificarTokenColilla(token, "secreto-de-prueba", 2_000), null);
});

test("cada colilla compartida apunta a un objeto inmutable versionado por ID y vencimiento", () => {
  assert.equal(
    pathnameColilla({ archivoId: "00000000-0000-4000-8000-000000000001", exp: 12_345 }),
    "colillas/12345/00000000-0000-4000-8000-000000000001.pdf"
  );
});

test("storage local queda fuera de public y entrega una referencia opaca", async () => {
  const previo = process.env.CONDOSYNC_STORAGE_DRIVER;
  process.env.CONDOSYNC_STORAGE_DRIVER = "local";
  const id = randomUUID();
  const pathname = `tests/${id}.pdf`;
  try {
    const stored = await putPrivate(pathname, new Blob(["%PDF-prueba"], { type: "application/pdf" }), {
      contentType: "application/pdf",
    });
    assert.match(stored.ref, /^local-blob:/);
    assert.equal(existsSync(path.join(process.cwd(), "public", "uploads", `${id}.pdf`)), false);
    const read = await readStoredBlob(stored.ref);
    assert.equal(read?.contentType, "application/pdf");
    assert.equal(await new Response(read?.stream).text(), "%PDF-prueba");
    assert.ok((await listPrivatePathnames("tests")).includes(pathname));
    await deleteStoredBlob(stored.ref);
  } finally {
    if (previo === undefined) delete process.env.CONDOSYNC_STORAGE_DRIVER;
    else process.env.CONDOSYNC_STORAGE_DRIVER = previo;
  }
});

test("rate limit toma solo la primera IP reenviada", () => {
  const headers = new Headers({ "x-forwarded-for": "203.0.113.8, 10.0.0.1" });
  assert.equal(ipDesdeHeaders(headers, true), "203.0.113.8");
  assert.equal(ipDesdeHeaders(headers, false), null);
  assert.equal(ipDesdeHeaders(new Headers(), true), null);
});

test("la pantalla Webpay solo acepta endpoints oficiales HTTPS", () => {
  assert.equal(
    urlWebpayPermitida("https://webpay3gint.transbank.cl/webpayserver/initTransaction"),
    "https://webpay3gint.transbank.cl/webpayserver/initTransaction"
  );
  assert.equal(urlWebpayPermitida("https://example.com/robar-token"), null);
  assert.equal(urlWebpayPermitida("https://webpay3g.transbank.cl.example.com/"), null);
  assert.equal(urlWebpayPermitida("http://webpay3g.transbank.cl/"), null);
});
