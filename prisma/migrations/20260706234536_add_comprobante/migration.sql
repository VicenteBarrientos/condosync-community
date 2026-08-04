-- CreateTable
CREATE TABLE "Comprobante" (
    "id" TEXT NOT NULL,
    "nombreArchivo" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "gastoComunId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Comprobante_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Comprobante_gastoComunId_idx" ON "Comprobante"("gastoComunId");

-- AddForeignKey
ALTER TABLE "Comprobante" ADD CONSTRAINT "Comprobante_gastoComunId_fkey" FOREIGN KEY ("gastoComunId") REFERENCES "GastoComun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
