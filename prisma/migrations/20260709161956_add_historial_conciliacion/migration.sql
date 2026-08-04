-- CreateTable
CREATE TABLE "HistorialConciliacion" (
    "id" TEXT NOT NULL,
    "senderName" TEXT NOT NULL,
    "unidadId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HistorialConciliacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HistorialConciliacion_senderName_key" ON "HistorialConciliacion"("senderName");

-- CreateIndex
CREATE INDEX "HistorialConciliacion_unidadId_idx" ON "HistorialConciliacion"("unidadId");

-- AddForeignKey
ALTER TABLE "HistorialConciliacion" ADD CONSTRAINT "HistorialConciliacion_unidadId_fkey" FOREIGN KEY ("unidadId") REFERENCES "Unidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;
