-- AlterTable
ALTER TABLE "notes" ADD COLUMN     "versions" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "aliases" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "survivor_id" UUID NOT NULL,

    CONSTRAINT "aliases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imports" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,
    "versions" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "imports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "script" TEXT,
    "romanization" TEXT,
    "app_language" TEXT,
    "meaning_language" TEXT,
    "daily_goal" INTEGER,
    "reminder_time" TEXT,
    "time_zone" TEXT,
    "deleted_at" TIMESTAMPTZ,
    "versions" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "words" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "characters" TEXT NOT NULL,
    "reading" TEXT NOT NULL,
    "meaning" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "import_id" UUID,
    "natural_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,
    "versions" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "words_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "aliases_user_id_idx" ON "aliases"("user_id");

-- CreateIndex
CREATE INDEX "aliases_survivor_id_idx" ON "aliases"("survivor_id");

-- CreateIndex
CREATE INDEX "imports_user_id_idx" ON "imports"("user_id");

-- CreateIndex
CREATE INDEX "settings_user_id_idx" ON "settings"("user_id");

-- CreateIndex
CREATE INDEX "words_user_id_natural_key_idx" ON "words"("user_id", "natural_key");

-- AddForeignKey
ALTER TABLE "aliases" ADD CONSTRAINT "aliases_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imports" ADD CONSTRAINT "imports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settings" ADD CONSTRAINT "settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "words" ADD CONSTRAINT "words_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- PowerSync replicates the new synced tables too.
ALTER PUBLICATION powersync ADD TABLE words, imports, settings, aliases;
