-- CreateEnum
CREATE TYPE "ModoReparto" AS ENUM ('PORCENTAJE', 'MONTO_FIJO');

-- CreateEnum
CREATE TYPE "CategoriaPartida" AS ENUM ('ADMINISTRACION', 'CONSUMO', 'CONSERVACION', 'OTROS');

-- AlterTable
ALTER TABLE "Cobro" ADD COLUMN     "interes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "montoCuota" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "montoFondo" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "saldoAnterior" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Condominio" ADD COLUMN     "esDemo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "fondoReservaEsquemaId" TEXT,
ADD COLUMN     "fondoReservaModo" "ModoReparto",
ADD COLUMN     "fondoReservaValor" INTEGER,
ADD COLUMN     "tasaMoraBasisPoints" INTEGER NOT NULL DEFAULT 103;

-- CreateTable
CREATE TABLE "EsquemaCoeficiente" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "modo" "ModoReparto" NOT NULL DEFAULT 'PORCENTAJE',
    "esDefault" BOOLEAN NOT NULL DEFAULT false,
    "condominioId" TEXT NOT NULL,

    CONSTRAINT "EsquemaCoeficiente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Coeficiente" (
    "id" TEXT NOT NULL,
    "esquemaId" TEXT NOT NULL,
    "unidadId" TEXT NOT NULL,
    "valor" INTEGER NOT NULL,

    CONSTRAINT "Coeficiente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Partida" (
    "id" TEXT NOT NULL,
    "categoria" "CategoriaPartida" NOT NULL,
    "descripcion" TEXT NOT NULL,
    "monto" INTEGER NOT NULL,
    "esquemaId" TEXT,
    "gastoComunId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Partida_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EsquemaCoeficiente_condominioId_idx" ON "EsquemaCoeficiente"("condominioId");

-- CreateIndex
CREATE UNIQUE INDEX "Coeficiente_esquemaId_unidadId_key" ON "Coeficiente"("esquemaId", "unidadId");

-- CreateIndex
CREATE INDEX "Partida_gastoComunId_idx" ON "Partida"("gastoComunId");

-- AddForeignKey
ALTER TABLE "EsquemaCoeficiente" ADD CONSTRAINT "EsquemaCoeficiente_condominioId_fkey" FOREIGN KEY ("condominioId") REFERENCES "Condominio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Coeficiente" ADD CONSTRAINT "Coeficiente_esquemaId_fkey" FOREIGN KEY ("esquemaId") REFERENCES "EsquemaCoeficiente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Coeficiente" ADD CONSTRAINT "Coeficiente_unidadId_fkey" FOREIGN KEY ("unidadId") REFERENCES "Unidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Partida" ADD CONSTRAINT "Partida_esquemaId_fkey" FOREIGN KEY ("esquemaId") REFERENCES "EsquemaCoeficiente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Partida" ADD CONSTRAINT "Partida_gastoComunId_fkey" FOREIGN KEY ("gastoComunId") REFERENCES "GastoComun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
