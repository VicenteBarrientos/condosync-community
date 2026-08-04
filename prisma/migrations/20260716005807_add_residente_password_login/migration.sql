-- AlterTable
ALTER TABLE "Residente" ADD COLUMN     "codigoAcceso" TEXT,
ADD COLUMN     "codigoAccesoExpira" TIMESTAMP(3),
ADD COLUMN     "passwordHash" TEXT;
