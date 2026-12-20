-- CreateTable
CREATE TABLE "MLModelArtifact" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "modelKey" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "featureNamesJson" JSONB NOT NULL,
    "weightsJson" JSONB NOT NULL,
    "intercept" DOUBLE PRECISION NOT NULL,
    "metricsJson" JSONB NOT NULL,
    "sampleCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MLModelArtifact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MLModelArtifact_organizationId_idx" ON "MLModelArtifact"("organizationId");

-- CreateIndex
CREATE INDEX "MLModelArtifact_organizationId_modelKey_createdAt_idx" ON "MLModelArtifact"("organizationId", "modelKey", "createdAt");

-- AddForeignKey
ALTER TABLE "MLModelArtifact" ADD CONSTRAINT "MLModelArtifact_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
