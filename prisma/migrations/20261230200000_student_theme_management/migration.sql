CREATE TABLE "StudentTheme" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "config" JSONB NOT NULL,
    "plan" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StudentTheme_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudentThemeRelease" (
    "id" TEXT NOT NULL,
    "themeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancelledBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,
    CONSTRAINT "StudentThemeRelease_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StudentThemeRelease_valid_window" CHECK ("endsAt" IS NULL OR "endsAt" > "startsAt")
);

CREATE INDEX "StudentThemeRelease_startsAt_endsAt_cancelledAt_idx" ON "StudentThemeRelease"("startsAt", "endsAt", "cancelledAt");
CREATE INDEX "StudentThemeRelease_themeId_idx" ON "StudentThemeRelease"("themeId");

CREATE TABLE "StudentThemeAsset" (
    "id" TEXT NOT NULL,
    "image" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StudentThemeAsset_pkey" PRIMARY KEY ("id")
);
