-- Firma del administrador para colillas + preferencia de auto-inserción.
ALTER TABLE "User" ADD COLUMN "firmaUrl" TEXT;
ALTER TABLE "User" ADD COLUMN "firmaAutoColilla" BOOLEAN NOT NULL DEFAULT true;
