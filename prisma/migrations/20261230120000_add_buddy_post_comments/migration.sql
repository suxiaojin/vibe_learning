ALTER TYPE "UserEventNotificationType" ADD VALUE 'buddy_post_commented';

CREATE TABLE "buddy_post_comments" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,
    CONSTRAINT "buddy_post_comments_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "user_event_notifications" ADD COLUMN "commentId" TEXT;

CREATE INDEX "buddy_post_comments_post_visible_idx" ON "buddy_post_comments"("postId", "deletedAt", "createdAt", "id");
CREATE INDEX "buddy_post_comments_authorId_createdAt_idx" ON "buddy_post_comments"("authorId", "createdAt");
CREATE INDEX "buddy_post_comments_deletedById_idx" ON "buddy_post_comments"("deletedById");
CREATE INDEX "buddy_post_comments_createdAt_id_idx" ON "buddy_post_comments"("createdAt", "id");
CREATE INDEX "user_event_notifications_commentId_idx" ON "user_event_notifications"("commentId");

ALTER TABLE "buddy_post_comments" ADD CONSTRAINT "buddy_post_comments_postId_fkey" FOREIGN KEY ("postId") REFERENCES "buddy_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "buddy_post_comments" ADD CONSTRAINT "buddy_post_comments_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "buddy_post_comments" ADD CONSTRAINT "buddy_post_comments_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "user_event_notifications" ADD CONSTRAINT "user_event_notifications_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "buddy_post_comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
