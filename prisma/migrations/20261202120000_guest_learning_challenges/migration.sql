CREATE TABLE "guest_learning_sessions" (
    "id" TEXT NOT NULL,
    "regionId" TEXT NOT NULL,
    "majorId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "guest_learning_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "guest_challenge_quizzes" (
    "id" TEXT NOT NULL,
    "guestSessionId" TEXT NOT NULL,
    "syllabusItemId" TEXT NOT NULL,
    "chapterChallengeVersionId" TEXT NOT NULL,
    "attempts" JSONB NOT NULL,
    "score" INTEGER,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "totalCount" INTEGER NOT NULL DEFAULT 0,
    "passed" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "guest_challenge_quizzes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "guest_learning_sessions_expiresAt_idx" ON "guest_learning_sessions"("expiresAt");
CREATE INDEX "guest_challenge_quizzes_guestSessionId_syllabusItemId_comp_idx"
    ON "guest_challenge_quizzes"("guestSessionId", "syllabusItemId", "completedAt");

ALTER TABLE "guest_challenge_quizzes" ADD CONSTRAINT "guest_challenge_quizzes_guestSessionId_fkey"
    FOREIGN KEY ("guestSessionId") REFERENCES "guest_learning_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
