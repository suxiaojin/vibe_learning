CREATE TABLE "official_study_material_categories" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "official_study_material_categories_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "official_study_material_categories_name_key" ON "official_study_material_categories"("name");
ALTER TABLE "official_study_materials" ADD COLUMN "categoryId" TEXT;
CREATE INDEX "official_study_materials_categoryId_idx" ON "official_study_materials"("categoryId");
ALTER TABLE "official_study_materials" ADD CONSTRAINT "official_study_materials_categoryId_fkey"
  FOREIGN KEY ("categoryId") REFERENCES "official_study_material_categories"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
