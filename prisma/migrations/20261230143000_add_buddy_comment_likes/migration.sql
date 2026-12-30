CREATE TABLE "buddy_post_comment_likes" (
    "id" TEXT NOT NULL,
    "commentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "buddy_post_comment_likes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "buddy_post_comment_likes_commentId_userId_key" ON "buddy_post_comment_likes"("commentId", "userId");
CREATE INDEX "buddy_post_comment_likes_commentId_active_idx" ON "buddy_post_comment_likes"("commentId", "active");
CREATE INDEX "buddy_post_comment_likes_userId_createdAt_idx" ON "buddy_post_comment_likes"("userId", "createdAt");

ALTER TABLE "buddy_post_comment_likes" ADD CONSTRAINT "buddy_post_comment_likes_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "buddy_post_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "buddy_post_comment_likes" ADD CONSTRAINT "buddy_post_comment_likes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
