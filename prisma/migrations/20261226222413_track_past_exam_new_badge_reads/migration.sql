ALTER TABLE "exam_papers" ADD COLUMN "newBadgeVersion" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "exam_paper_new_badge_reads" (
    "paperId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    CONSTRAINT "exam_paper_new_badge_reads_pkey" PRIMARY KEY ("paperId", "userId", "version")
);

CREATE INDEX "exam_paper_new_badge_reads_userId_idx" ON "exam_paper_new_badge_reads"("userId");

ALTER TABLE "exam_paper_new_badge_reads" ADD CONSTRAINT "exam_paper_new_badge_reads_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "exam_papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "exam_paper_new_badge_reads" ADD CONSTRAINT "exam_paper_new_badge_reads_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
