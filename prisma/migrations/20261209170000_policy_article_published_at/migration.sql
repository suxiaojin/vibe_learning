ALTER TABLE "policy_articles" ADD COLUMN "publishedAt" TIMESTAMP(3);

UPDATE "policy_articles" AS article
SET "publishedAt" = COALESCE(publication."publishedAt", article."createdAt")
FROM (SELECT "id" FROM "policy_articles") AS existing
LEFT JOIN "policy_publications" AS publication ON publication."articleId" = existing."id"
WHERE article."id" = existing."id";

ALTER TABLE "policy_articles" ALTER COLUMN "publishedAt" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "policy_articles" ALTER COLUMN "publishedAt" SET NOT NULL;
