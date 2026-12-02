ALTER TABLE "guest_learning_sessions"
    ALTER COLUMN "regionId" DROP NOT NULL,
    ALTER COLUMN "majorId" DROP NOT NULL;

CREATE TABLE "guest_daily_logins" (
    "guestSessionId" TEXT NOT NULL,
    "occurredOn" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "amount" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "note" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    CONSTRAINT "guest_daily_logins_pkey" PRIMARY KEY ("guestSessionId", "occurredOn"),
    CONSTRAINT "guest_daily_logins_guestSessionId_fkey" FOREIGN KEY ("guestSessionId")
        REFERENCES "guest_learning_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
