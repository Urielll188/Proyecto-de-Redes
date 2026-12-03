-- CreateEnum
CREATE TYPE "WhatsappStatus" AS ENUM ('DESCONECTADO', 'ESPERANDO_QR', 'CONECTADO');

-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "whatsappJid" TEXT;

-- CreateTable
CREATE TABLE "WhatsappInstance" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "instanceName" TEXT NOT NULL,
    "status" "WhatsappStatus" NOT NULL DEFAULT 'DESCONECTADO',
    "phone" TEXT,
    "lastQr" TEXT,
    "lastQrAt" TIMESTAMP(3),
    "connectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsappInstance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsappInstance_businessId_key" ON "WhatsappInstance"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsappInstance_instanceName_key" ON "WhatsappInstance"("instanceName");

-- CreateIndex
CREATE UNIQUE INDEX "Message_conversationId_externalId_key" ON "Message"("conversationId", "externalId");

-- AddForeignKey
ALTER TABLE "WhatsappInstance" ADD CONSTRAINT "WhatsappInstance_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

