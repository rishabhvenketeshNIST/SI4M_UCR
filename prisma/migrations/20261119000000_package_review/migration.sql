-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_GapPackage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "gapId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "reviewedContent" TEXT,
    "sectionReviews" TEXT,
    "reviewedAt" DATETIME,
    "reviewedByUserId" TEXT,
    "revisionOfId" TEXT,
    CONSTRAINT "GapPackage_gapId_fkey" FOREIGN KEY ("gapId") REFERENCES "StandardsGap" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_GapPackage" ("content", "createdAt", "createdByUserId", "gapId", "id", "model", "promptVersion", "provider") SELECT "content", "createdAt", "createdByUserId", "gapId", "id", "model", "promptVersion", "provider" FROM "GapPackage";
DROP TABLE "GapPackage";
ALTER TABLE "new_GapPackage" RENAME TO "GapPackage";
CREATE INDEX "GapPackage_gapId_idx" ON "GapPackage"("gapId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

