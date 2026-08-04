-- CreateTable
CREATE TABLE "ImportBatch" (
    "id" TEXT NOT NULL,
    "condominioId" TEXT NOT NULL,
    "origen" TEXT NOT NULL DEFAULT 'IA',
    "unidades" INTEGER NOT NULL DEFAULT 0,
    "periodos" INTEGER NOT NULL DEFAULT 0,
    "partidas" INTEGER NOT NULL DEFAULT 0,
    "montoTotal" INTEGER NOT NULL DEFAULT 0,
    "fechaVencimientoDia" INTEGER,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ImportBatch_condominioId_idx" ON "ImportBatch"("condominioId");

-- AddForeignKey
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_condominioId_fkey" FOREIGN KEY ("condominioId") REFERENCES "Condominio"("id") ON DELETE CASCADE ON UPDATE CASCADE;
