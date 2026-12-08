CREATE TYPE "PolicyRegion" AS ENUM ('jiangsu', 'henan');
CREATE TYPE "PolicyCategory" AS ENUM ('registration', 'exam', 'syllabus', 'admissions', 'scores', 'application');

CREATE TABLE "policy_articles" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "region" "PolicyRegion" NOT NULL,
    "examYear" INTEGER NOT NULL,
    "category" "PolicyCategory" NOT NULL,
    "summary" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "sourceName" TEXT,
    "sourceUrl" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "policy_articles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "policy_publications" (
    "articleId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "region" "PolicyRegion" NOT NULL,
    "examYear" INTEGER NOT NULL,
    "category" "PolicyCategory" NOT NULL,
    "summary" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "sourceName" TEXT,
    "sourceUrl" TEXT,
    "revision" INTEGER NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "policy_publications_pkey" PRIMARY KEY ("articleId")
);

CREATE UNIQUE INDEX "policy_articles_slug_key" ON "policy_articles"("slug");
CREATE INDEX "policy_articles_updatedAt_id_idx" ON "policy_articles"("updatedAt", "id");
CREATE INDEX "policy_publications_isPublished_publishedAt_articleId_idx" ON "policy_publications"("isPublished", "publishedAt", "articleId");
CREATE INDEX "policy_publications_isPublished_region_examYear_category_idx" ON "policy_publications"("isPublished", "region", "examYear", "category");
ALTER TABLE "policy_publications" ADD CONSTRAINT "policy_publications_articleId_fkey"
    FOREIGN KEY ("articleId") REFERENCES "policy_articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
