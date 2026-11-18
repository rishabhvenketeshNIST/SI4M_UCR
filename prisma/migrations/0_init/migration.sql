-- CreateTable
CREATE TABLE "UseCase" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "formVersion" INTEGER NOT NULL DEFAULT 7,
    "answers" TEXT NOT NULL DEFAULT '{}',
    "submitterName" TEXT,
    "submitterOrg" TEXT,
    "submitterEmail" TEXT,
    "submittedByUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "submittedAt" DATETIME,
    "publishedAt" DATETIME,
    "reviewNote" TEXT,
    "synthetic" BOOLEAN NOT NULL DEFAULT false,
    "embedding" TEXT,
    "gapEmbedding" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "UseCase_submittedByUserId_fkey" FOREIGN KEY ("submittedByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "UseCaseFacet" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "useCaseId" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    CONSTRAINT "UseCaseFacet_useCaseId_fkey" FOREIGN KEY ("useCaseId") REFERENCES "UseCase" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "UseCaseRevision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "useCaseId" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "submittedAt" DATETIME,
    "reviewedAt" DATETIME,
    "reviewNote" TEXT,
    "createdByUserId" TEXT,
    "reviewedByUserId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "UseCaseRevision_useCaseId_fkey" FOREIGN KEY ("useCaseId") REFERENCES "UseCase" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "UseCaseRevision_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "UseCaseRevision_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "organization" TEXT,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'user',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" DATETIME
);

-- CreateTable
CREATE TABLE "StandardsGap" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'candidate',
    "reviewNote" TEXT,
    "reviewedByUserId" TEXT,
    "reviewedAt" DATETIME,
    "mergedIntoId" TEXT,
    "priorityOverride" REAL,
    "overrideJustification" TEXT,
    "decidedTimeframe" TEXT,
    "decisionNote" TEXT,
    "aggregates" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "StandardsGapUseCase" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "gapId" TEXT NOT NULL,
    "useCaseId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "confidence" REAL NOT NULL,
    CONSTRAINT "StandardsGapUseCase_gapId_fkey" FOREIGN KEY ("gapId") REFERENCES "StandardsGap" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StandardsGapUseCase_useCaseId_fkey" FOREIGN KEY ("useCaseId") REFERENCES "UseCase" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GapPackage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "gapId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GapPackage_gapId_fkey" FOREIGN KEY ("gapId") REFERENCES "StandardsGap" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "target" TEXT,
    "detail" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "token" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "UseCase_status_idx" ON "UseCase"("status");

-- CreateIndex
CREATE INDEX "UseCase_submittedByUserId_idx" ON "UseCase"("submittedByUserId");

-- CreateIndex
CREATE INDEX "UseCaseFacet_fieldId_value_idx" ON "UseCaseFacet"("fieldId", "value");

-- CreateIndex
CREATE INDEX "UseCaseFacet_useCaseId_idx" ON "UseCaseFacet"("useCaseId");

-- CreateIndex
CREATE INDEX "UseCaseRevision_useCaseId_status_idx" ON "UseCaseRevision"("useCaseId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "StandardsGap_key_key" ON "StandardsGap"("key");

-- CreateIndex
CREATE INDEX "StandardsGap_category_idx" ON "StandardsGap"("category");

-- CreateIndex
CREATE INDEX "StandardsGap_status_idx" ON "StandardsGap"("status");

-- CreateIndex
CREATE INDEX "StandardsGapUseCase_useCaseId_idx" ON "StandardsGapUseCase"("useCaseId");

-- CreateIndex
CREATE UNIQUE INDEX "StandardsGapUseCase_gapId_useCaseId_key" ON "StandardsGapUseCase"("gapId", "useCaseId");

-- CreateIndex
CREATE INDEX "GapPackage_gapId_idx" ON "GapPackage"("gapId");

-- CreateIndex
CREATE INDEX "AuditEvent_action_idx" ON "AuditEvent"("action");

-- CreateIndex
CREATE INDEX "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Session_token_key" ON "Session"("token");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

