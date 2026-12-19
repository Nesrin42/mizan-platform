-- CreateTable
CREATE TABLE "ValidationRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdByName" TEXT,
    "label" TEXT NOT NULL,
    "referenceDeg" DOUBLE PRECISION NOT NULL,
    "cameraDeg" DOUBLE PRECISION NOT NULL,
    "exerciseKey" TEXT,
    "sourceMethod" TEXT NOT NULL DEFAULT 'manual',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ValidationRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ValidationRecord_organizationId_idx" ON "ValidationRecord"("organizationId");

-- CreateIndex
CREATE INDEX "ValidationRecord_organizationId_createdAt_idx" ON "ValidationRecord"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "ValidationRecord" ADD CONSTRAINT "ValidationRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

