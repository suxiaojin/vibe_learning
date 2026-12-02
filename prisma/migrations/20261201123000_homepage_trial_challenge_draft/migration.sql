ALTER TABLE "homepage_trial_configs"
  ADD COLUMN "targetQuestionCount" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN "draftQuestionIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "homepage_trial_configs" AS config
SET "targetQuestionCount" = CARDINALITY(existing.ids),
    "draftQuestionIds" = existing.ids
FROM (
  SELECT "regionId", "majorId", ARRAY_AGG("questionId" ORDER BY "sortOrder", "questionId") AS ids
  FROM "homepage_trial_questions"
  GROUP BY "regionId", "majorId"
) AS existing
WHERE config."regionId" = existing."regionId" AND config."majorId" = existing."majorId";
