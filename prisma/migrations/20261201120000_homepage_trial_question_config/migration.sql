CREATE TABLE "homepage_trial_configs" (
    "regionId" TEXT NOT NULL,
    "majorId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "homepage_trial_configs_pkey" PRIMARY KEY ("regionId", "majorId")
);

CREATE TABLE "homepage_trial_questions" (
    "regionId" TEXT NOT NULL,
    "majorId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "homepage_trial_questions_pkey" PRIMARY KEY ("regionId", "majorId", "questionId")
);

CREATE INDEX "homepage_trial_questions_regionId_majorId_sortOrder_idx"
    ON "homepage_trial_questions"("regionId", "majorId", "sortOrder");
CREATE INDEX "homepage_trial_questions_questionId_idx" ON "homepage_trial_questions"("questionId");

ALTER TABLE "homepage_trial_configs" ADD CONSTRAINT "homepage_trial_configs_regionId_majorId_fkey"
    FOREIGN KEY ("regionId", "majorId") REFERENCES "region_majors"("regionId", "majorId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "homepage_trial_questions" ADD CONSTRAINT "homepage_trial_questions_regionId_majorId_fkey"
    FOREIGN KEY ("regionId", "majorId") REFERENCES "homepage_trial_configs"("regionId", "majorId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "homepage_trial_questions" ADD CONSTRAINT "homepage_trial_questions_questionId_fkey"
    FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
