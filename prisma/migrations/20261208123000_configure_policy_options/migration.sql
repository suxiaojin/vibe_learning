BEGIN;

CREATE TYPE "PolicyOptionKind" AS ENUM ('region', 'category');

CREATE TABLE "policy_options" (
    "id" TEXT NOT NULL,
    "kind" "PolicyOptionKind" NOT NULL,
    "label" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "policy_options_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "policy_options_kind_label_key" ON "policy_options"("kind", "label");
CREATE INDEX "policy_options_kind_isActive_createdAt_idx" ON "policy_options"("kind", "isActive", "createdAt");

INSERT INTO "policy_options" ("id", "kind", "label") VALUES
    ('jiangsu', 'region', '江苏专转本'),
    ('henan', 'region', '河南专升本'),
    ('registration', 'category', '报名与资格'),
    ('exam', 'category', '考试安排'),
    ('syllabus', 'category', '大纲与科目'),
    ('admissions', 'category', '院校与招生计划'),
    ('scores', 'category', '成绩与分数线'),
    ('application', 'category', '志愿与录取');

ALTER TABLE "policy_articles"
    ALTER COLUMN "region" TYPE TEXT USING "region"::text,
    ALTER COLUMN "category" TYPE TEXT USING "category"::text,
    ADD COLUMN "author" TEXT,
    ADD CONSTRAINT "policy_articles_region_fkey" FOREIGN KEY ("region") REFERENCES "policy_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "policy_articles_category_fkey" FOREIGN KEY ("category") REFERENCES "policy_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "policy_publications"
    ALTER COLUMN "region" TYPE TEXT USING "region"::text,
    ALTER COLUMN "category" TYPE TEXT USING "category"::text,
    ADD COLUMN "author" TEXT,
    ADD CONSTRAINT "policy_publications_region_fkey" FOREIGN KEY ("region") REFERENCES "policy_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "policy_publications_category_fkey" FOREIGN KEY ("category") REFERENCES "policy_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DROP TYPE "PolicyRegion";
DROP TYPE "PolicyCategory";

COMMIT;
