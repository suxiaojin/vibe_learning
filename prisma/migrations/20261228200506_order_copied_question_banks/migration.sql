ALTER TABLE "exam_papers" ADD COLUMN "otherSortOrder" INTEGER;

WITH ranked AS (
    SELECT "id", ROW_NUMBER() OVER (
        PARTITION BY "ownerType", "majorId", "publicSubjectId"
        ORDER BY "year" DESC, "updatedAt" DESC, "id" ASC
    )::INTEGER AS position
    FROM "exam_papers"
    WHERE "copiedFromRegionId" IS NOT NULL
)
UPDATE "exam_papers" AS paper
SET "otherSortOrder" = ranked.position
FROM ranked
WHERE paper."id" = ranked."id";
