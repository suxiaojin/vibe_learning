ALTER TYPE "UserEventNotificationType" ADD VALUE 'buddy_post_mentioned';

ALTER TABLE "users" ADD COLUMN "buddyPostImageAllowed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "buddyPostMentionAllowed" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "buddy_post_images" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    CONSTRAINT "buddy_post_images_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "buddy_post_mentions" (
    "postId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "buddy_post_mentions_pkey" PRIMARY KEY ("postId", "recipientId")
);

CREATE UNIQUE INDEX "buddy_post_images_objectKey_key" ON "buddy_post_images"("objectKey");
CREATE INDEX "buddy_post_images_postId_position_idx" ON "buddy_post_images"("postId", "position");
CREATE INDEX "buddy_post_mentions_recipientId_idx" ON "buddy_post_mentions"("recipientId");

ALTER TABLE "buddy_post_images" ADD CONSTRAINT "buddy_post_images_postId_fkey" FOREIGN KEY ("postId") REFERENCES "buddy_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "buddy_post_mentions" ADD CONSTRAINT "buddy_post_mentions_postId_fkey" FOREIGN KEY ("postId") REFERENCES "buddy_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "buddy_post_mentions" ADD CONSTRAINT "buddy_post_mentions_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
