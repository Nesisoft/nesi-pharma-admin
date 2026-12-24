-- CreateEnum
CREATE TYPE "WebsiteRequestKind" AS ENUM ('FREE_VERSION', 'LICENCE');

-- CreateEnum
CREATE TYPE "WebsiteRequestStatus" AS ENUM ('NEW', 'CONTACTED', 'DONE', 'CLOSED');

-- CreateTable
CREATE TABLE "website_requests" (
    "id" TEXT NOT NULL,
    "sendId" TEXT NOT NULL,
    "kind" "WebsiteRequestKind" NOT NULL,
    "status" "WebsiteRequestStatus" NOT NULL DEFAULT 'NEW',
    "name" TEXT NOT NULL,
    "pharmacyName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "town" TEXT,
    "region" TEXT,
    "need" TEXT,
    "planCode" TEXT,
    "pcs" INTEGER,
    "branches" INTEGER,
    "message" TEXT,
    "staffNotes" TEXT,
    "pharmacyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "website_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "website_requests_sendId_key" ON "website_requests"("sendId");

-- CreateIndex
CREATE INDEX "website_requests_status_createdAt_idx" ON "website_requests"("status", "createdAt");

-- CreateIndex
CREATE INDEX "website_requests_createdAt_idx" ON "website_requests"("createdAt");

-- AddForeignKey
ALTER TABLE "website_requests" ADD CONSTRAINT "website_requests_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "pharmacies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
