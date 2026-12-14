ALTER TABLE "exam_papers" ADD COLUMN "publicDetailPublished" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "exam_paper_questions"
  ADD COLUMN "publicPreviewQuestionUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "publicPreviewAnalysis" BOOLEAN NOT NULL DEFAULT false;

-- Preserve the public URLs for papers already selected in either homepage format.
UPDATE "exam_papers" AS paper
SET "publicDetailPublished" = true
FROM "system_settings" AS settings
WHERE settings.id = 'default'
  AND paper."paperType" = 'real_exam'
  AND NOT paper."isCrossRegionCopy"
  AND (
    (settings."homepageContent" -> 'index:papers' -> 'paperIds') ? paper.id
    OR (jsonb_typeof(settings."homepageContent" -> 'index:papers') = 'array'
      AND (settings."homepageContent" -> 'index:papers') ? (
        paper."regionId" || ':' || CASE paper."ownerType"
          WHEN 'public_subject' THEN 'public:' || paper."publicSubjectId"
          WHEN 'major' THEN 'major:' || paper."majorId"
        END
      ))
  );
