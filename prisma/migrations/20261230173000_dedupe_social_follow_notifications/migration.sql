CREATE TABLE "social_follow_notification_history" (
    "followerId" TEXT NOT NULL,
    "followingId" TEXT NOT NULL,

    CONSTRAINT "social_follow_notification_history_pkey" PRIMARY KEY ("followerId", "followingId")
);

CREATE INDEX "social_follow_notification_history_followingId_idx" ON "social_follow_notification_history"("followingId");

ALTER TABLE "social_follow_notification_history" ADD CONSTRAINT "social_follow_notification_history_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "social_follow_notification_history" ADD CONSTRAINT "social_follow_notification_history_followingId_fkey" FOREIGN KEY ("followingId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Preserve first-follow history for currently existing follows as well as prior notifications.
INSERT INTO "social_follow_notification_history" ("followerId", "followingId")
SELECT "followerId", "followingId" FROM "social_follows"
UNION
SELECT "actorId", "recipientId" FROM "user_event_notifications"
WHERE "type" = 'social_followed' AND "actorId" IS NOT NULL
ON CONFLICT DO NOTHING;
