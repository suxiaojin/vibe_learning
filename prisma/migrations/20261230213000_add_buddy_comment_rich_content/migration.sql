ALTER TYPE "UserEventNotificationType" ADD VALUE 'buddy_comment_mentioned';

ALTER TABLE "users" ADD COLUMN "buddyPostLinkAllowed" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "buddy_post_comment_images" (
    "id" TEXT NOT NULL,
    "commentId" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    CONSTRAINT "buddy_post_comment_images_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "buddy_post_comment_mentions" (
    "commentId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    CONSTRAINT "buddy_post_comment_mentions_pkey" PRIMARY KEY ("commentId", "recipientId")
);

CREATE UNIQUE INDEX "buddy_post_comment_images_objectKey_key" ON "buddy_post_comment_images"("objectKey");
CREATE INDEX "buddy_post_comment_images_commentId_position_idx" ON "buddy_post_comment_images"("commentId", "position");
CREATE INDEX "buddy_post_comment_mentions_recipientId_idx" ON "buddy_post_comment_mentions"("recipientId");

ALTER TABLE "buddy_post_comment_images" ADD CONSTRAINT "buddy_post_comment_images_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "buddy_post_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "buddy_post_comment_mentions" ADD CONSTRAINT "buddy_post_comment_mentions_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "buddy_post_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "buddy_post_comment_mentions" ADD CONSTRAINT "buddy_post_comment_mentions_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
