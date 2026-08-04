-- CreateEnum
CREATE TYPE "EstadoVotacion" AS ENUM ('ABIERTA', 'CERRADA');

-- CreateTable
CREATE TABLE "Votacion" (
    "id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT,
    "estado" "EstadoVotacion" NOT NULL DEFAULT 'ABIERTA',
    "fechaCierre" TIMESTAMP(3),
    "condominioId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Votacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpcionVotacion" (
    "id" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "votacionId" TEXT NOT NULL,

    CONSTRAINT "OpcionVotacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Voto" (
    "id" TEXT NOT NULL,
    "votacionId" TEXT NOT NULL,
    "opcionId" TEXT NOT NULL,
    "unidadId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Voto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Votacion_condominioId_idx" ON "Votacion"("condominioId");

-- CreateIndex
CREATE INDEX "OpcionVotacion_votacionId_idx" ON "OpcionVotacion"("votacionId");

-- CreateIndex
CREATE INDEX "Voto_opcionId_idx" ON "Voto"("opcionId");

-- CreateIndex
CREATE UNIQUE INDEX "Voto_votacionId_unidadId_key" ON "Voto"("votacionId", "unidadId");

-- AddForeignKey
ALTER TABLE "Votacion" ADD CONSTRAINT "Votacion_condominioId_fkey" FOREIGN KEY ("condominioId") REFERENCES "Condominio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpcionVotacion" ADD CONSTRAINT "OpcionVotacion_votacionId_fkey" FOREIGN KEY ("votacionId") REFERENCES "Votacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voto" ADD CONSTRAINT "Voto_votacionId_fkey" FOREIGN KEY ("votacionId") REFERENCES "Votacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voto" ADD CONSTRAINT "Voto_opcionId_fkey" FOREIGN KEY ("opcionId") REFERENCES "OpcionVotacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voto" ADD CONSTRAINT "Voto_unidadId_fkey" FOREIGN KEY ("unidadId") REFERENCES "Unidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;
