-- AlterTable
ALTER TABLE "Residente" ADD COLUMN     "emailVerificadoEn" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "TokenAccesoResidente" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "residenteId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "usadoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TokenAccesoResidente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SesionResidente" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "residenteId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SesionResidente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Comunicado" (
    "id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL,
    "paraTodos" BOOLEAN NOT NULL DEFAULT true,
    "condominioId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Comunicado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComunicadoUnidad" (
    "id" TEXT NOT NULL,
    "comunicadoId" TEXT NOT NULL,
    "unidadId" TEXT NOT NULL,

    CONSTRAINT "ComunicadoUnidad_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TokenAccesoResidente_token_key" ON "TokenAccesoResidente"("token");

-- CreateIndex
CREATE INDEX "TokenAccesoResidente_residenteId_idx" ON "TokenAccesoResidente"("residenteId");

-- CreateIndex
CREATE UNIQUE INDEX "SesionResidente_token_key" ON "SesionResidente"("token");

-- CreateIndex
CREATE INDEX "SesionResidente_residenteId_idx" ON "SesionResidente"("residenteId");

-- CreateIndex
CREATE INDEX "Comunicado_condominioId_idx" ON "Comunicado"("condominioId");

-- CreateIndex
CREATE INDEX "ComunicadoUnidad_unidadId_idx" ON "ComunicadoUnidad"("unidadId");

-- CreateIndex
CREATE UNIQUE INDEX "ComunicadoUnidad_comunicadoId_unidadId_key" ON "ComunicadoUnidad"("comunicadoId", "unidadId");

-- AddForeignKey
ALTER TABLE "TokenAccesoResidente" ADD CONSTRAINT "TokenAccesoResidente_residenteId_fkey" FOREIGN KEY ("residenteId") REFERENCES "Residente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SesionResidente" ADD CONSTRAINT "SesionResidente_residenteId_fkey" FOREIGN KEY ("residenteId") REFERENCES "Residente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comunicado" ADD CONSTRAINT "Comunicado_condominioId_fkey" FOREIGN KEY ("condominioId") REFERENCES "Condominio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComunicadoUnidad" ADD CONSTRAINT "ComunicadoUnidad_comunicadoId_fkey" FOREIGN KEY ("comunicadoId") REFERENCES "Comunicado"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComunicadoUnidad" ADD CONSTRAINT "ComunicadoUnidad_unidadId_fkey" FOREIGN KEY ("unidadId") REFERENCES "Unidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;
