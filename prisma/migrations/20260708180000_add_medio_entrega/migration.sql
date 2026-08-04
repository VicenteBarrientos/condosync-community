-- CreateEnum
CREATE TYPE "MedioEntrega" AS ENUM ('IMPRESO', 'EMAIL', 'WHATSAPP');

-- AlterTable
ALTER TABLE "Residente" ADD COLUMN "medioEntrega" "MedioEntrega" NOT NULL DEFAULT 'IMPRESO';

-- Backfill: residentes con email → EMAIL (sin email quedan IMPRESO)
UPDATE "Residente" SET "medioEntrega" = 'EMAIL' WHERE "email" IS NOT NULL AND TRIM("email") <> '';