-- AlterEnum
ALTER TYPE "BuddyPostShareType" ADD VALUE 'weekly_report_card';

-- CreateTable
CREATE TABLE "study_activity_days" (
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "activeSeconds" INTEGER NOT NULL DEFAULT 0,
    "lastPingAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_activity_days_pkey" PRIMARY KEY ("userId","date")
);

-- CreateTable
CREATE TABLE "weekly_report_issues" (
    "id" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "config" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weekly_report_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weekly_reports" (
    "id" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "weekly_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weekly_report_media" (
    "id" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "body" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "weekly_report_media_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "weekly_report_issues_weekStart_key" ON "weekly_report_issues"("weekStart");

-- CreateIndex
CREATE INDEX "weekly_reports_userId_createdAt_idx" ON "weekly_reports"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_reports_issueId_userId_key" ON "weekly_reports"("issueId", "userId");

-- CreateIndex
CREATE INDEX "question_attempts_userId_createdAt_idx" ON "question_attempts"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "question_attempts_createdAt_userId_idx" ON "question_attempts"("createdAt", "userId");

-- AddForeignKey
ALTER TABLE "study_activity_days" ADD CONSTRAINT "study_activity_days_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_reports" ADD CONSTRAINT "weekly_reports_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "weekly_report_issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_reports" ADD CONSTRAINT "weekly_reports_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
