-- Move uploaded receipts/invoices from the monthly charge to the concrete expense line.
ALTER TABLE "Comprobante" ADD COLUMN "partidaId" TEXT;

UPDATE "Comprobante"
SET "partidaId" = (
  SELECT "Partida"."id"
  FROM "Partida"
  WHERE "Partida"."gastoComunId" = "Comprobante"."gastoComunId"
  ORDER BY "Partida"."createdAt" ASC, "Partida"."id" ASC
  LIMIT 1
);

DELETE FROM "Comprobante" WHERE "partidaId" IS NULL;

DROP INDEX IF EXISTS "Comprobante_gastoComunId_idx";
ALTER TABLE "Comprobante" DROP CONSTRAINT IF EXISTS "Comprobante_gastoComunId_fkey";
ALTER TABLE "Comprobante" DROP COLUMN "gastoComunId";
ALTER TABLE "Comprobante" ALTER COLUMN "partidaId" SET NOT NULL;

CREATE INDEX "Comprobante_partidaId_idx" ON "Comprobante"("partidaId");
ALTER TABLE "Comprobante" ADD CONSTRAINT "Comprobante_partidaId_fkey" FOREIGN KEY ("partidaId") REFERENCES "Partida"("id") ON DELETE CASCADE ON UPDATE CASCADE;
