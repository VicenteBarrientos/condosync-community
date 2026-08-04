-- CreateEnum
CREATE TYPE "EstadoAviso" AS ENUM ('ENVIADO', 'FALLIDO');

-- DropForeignKey
ALTER TABLE "Aviso" DROP CONSTRAINT "Aviso_cobroId_fkey";

-- AlterTable
ALTER TABLE "Aviso" ADD COLUMN     "error" TEXT,
ADD COLUMN     "mensaje" TEXT,
DROP COLUMN "estado",
ADD COLUMN     "estado" "EstadoAviso" NOT NULL DEFAULT 'ENVIADO';

-- AlterTable
ALTER TABLE "Cobro" ALTER COLUMN "monto" SET DATA TYPE INTEGER;

-- AlterTable
ALTER TABLE "Condominio" ADD COLUMN     "banco" TEXT,
ADD COLUMN     "nombreTitular" TEXT,
ADD COLUMN     "numeroCuenta" TEXT,
ADD COLUMN     "rutTitular" TEXT,
ADD COLUMN     "tipoCuenta" TEXT;

-- AlterTable
ALTER TABLE "GastoComun" ADD COLUMN     "descripcion" TEXT,
ADD COLUMN     "fechaVencimiento" TIMESTAMP(3),
ADD COLUMN     "montoTotal" INTEGER;

-- AlterTable
ALTER TABLE "Unidad" ADD COLUMN     "metrosCuadrados" DOUBLE PRECISION;

-- CreateIndex
CREATE INDEX "Aviso_cobroId_idx" ON "Aviso"("cobroId");

-- CreateIndex
CREATE INDEX "Cobro_unidadId_idx" ON "Cobro"("unidadId");

-- CreateIndex
CREATE INDEX "Cobro_gastoComunId_estado_idx" ON "Cobro"("gastoComunId", "estado");

-- CreateIndex
CREATE INDEX "Condominio_userId_idx" ON "Condominio"("userId");

-- CreateIndex
CREATE INDEX "GastoComun_condominioId_idx" ON "GastoComun"("condominioId");

-- CreateIndex
CREATE INDEX "Unidad_condominioId_idx" ON "Unidad"("condominioId");

-- AddForeignKey
ALTER TABLE "Aviso" ADD CONSTRAINT "Aviso_cobroId_fkey" FOREIGN KEY ("cobroId") REFERENCES "Cobro"("id") ON DELETE CASCADE ON UPDATE CASCADE;
