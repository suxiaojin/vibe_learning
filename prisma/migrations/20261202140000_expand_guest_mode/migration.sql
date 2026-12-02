ALTER TABLE "guest_learning_sessions" ADD COLUMN "publicSubjectId" TEXT;
ALTER TABLE "quiz_sessions" ADD COLUMN "guestSourceQuizId" TEXT;
CREATE INDEX "quiz_sessions_guest_source_idx" ON "quiz_sessions"("userId", "syllabusItemId", "guestSourceQuizId");
ALTER TABLE "buddy_posts" ADD COLUMN "visibleToGuests" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "buddy_posts_guest_feed_idx" ON "buddy_posts"("visibleToGuests", "createdAt", "id");
