ALTER TABLE "buddy_posts" ADD COLUMN "imageCount" INTEGER NOT NULL DEFAULT 0;

UPDATE "buddy_posts" AS post SET "imageCount" = images.total
FROM (SELECT "postId", COUNT(*)::INTEGER AS total FROM "buddy_post_images" GROUP BY "postId") AS images
WHERE post.id = images."postId";

ALTER TABLE "buddy_posts" DROP CONSTRAINT "buddy_posts_shape_check";

ALTER TABLE "buddy_posts" ADD CONSTRAINT "buddy_posts_shape_check" CHECK (
    "imageCount" BETWEEN 0 AND 9 AND (
      ("type" = 'original' AND "originalPostId" IS NULL AND "content" IS NOT NULL AND
        (length(btrim("content")) >= 1 OR "imageCount" > 0 OR ("sharePayload" IS NOT NULL AND "sharePayload" <> 'null'::jsonb)))
      OR
      ("type" = 'repost' AND "originalPostId" IS NOT NULL AND ("content" IS NULL OR length(btrim("content")) >= 1))
    )
);
