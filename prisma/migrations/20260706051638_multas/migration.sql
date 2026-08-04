-- CreateEnum
CREATE TYPE "EstadoMulta" AS ENUM ('PENDIENTE', 'COBRADA', 'ANULADA');

-- AlterTable
ALTER TABLE "Cobro" ADD COLUMN     "montoMultas" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Multa" (
    "id" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "monto" INTEGER NOT NULL,
    "estado" "EstadoMulta" NOT NULL DEFAULT 'PENDIENTE',
    "unidadId" TEXT NOT NULL,
    "cobroId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Multa_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Multa_unidadId_estado_idx" ON "Multa"("unidadId", "estado");

-- AddForeignKey
ALTER TABLE "Multa" ADD CONSTRAINT "Multa_unidadId_fkey" FOREIGN KEY ("unidadId") REFERENCES "Unidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Multa" ADD CONSTRAINT "Multa_cobroId_fkey" FOREIGN KEY ("cobroId") REFERENCES "Cobro"("id") ON DELETE SET NULL ON UPDATE CASCADE;
