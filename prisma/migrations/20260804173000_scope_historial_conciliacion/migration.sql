-- Scope learned bank-sender mappings to one condominium. The previous global
-- unique key could leak or overwrite mappings across tenants.
ALTER TABLE "HistorialConciliacion" ADD COLUMN "condominioId" TEXT;

UPDATE "HistorialConciliacion" AS h
SET "condominioId" = u."condominioId"
FROM "Unidad" AS u
WHERE h."unidadId" = u."id";

ALTER TABLE "HistorialConciliacion" ALTER COLUMN "condominioId" SET NOT NULL;

DROP INDEX "HistorialConciliacion_senderName_key";

CREATE UNIQUE INDEX "HistorialConciliacion_condominioId_senderName_key"
ON "HistorialConciliacion"("condominioId", "senderName");

CREATE INDEX "HistorialConciliacion_condominioId_idx"
ON "HistorialConciliacion"("condominioId");

ALTER TABLE "HistorialConciliacion"
ADD CONSTRAINT "HistorialConciliacion_condominioId_fkey"
FOREIGN KEY ("condominioId") REFERENCES "Condominio"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
