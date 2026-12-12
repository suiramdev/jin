-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "word_id" UUID NOT NULL,
    "skill" TEXT NOT NULL,
    "rating" TEXT NOT NULL,
    "exercise" TEXT NOT NULL,
    "reviewed_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reviews_user_id_idx" ON "reviews"("user_id");

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- PowerSync replicates the review log too.
ALTER PUBLICATION powersync ADD TABLE reviews;
