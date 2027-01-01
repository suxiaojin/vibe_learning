ALTER TABLE "buddy_posts" ADD COLUMN "pinnedAt" TIMESTAMP(3);

CREATE INDEX "buddy_posts_pinnedAt_idx" ON "buddy_posts"("pinnedAt");
