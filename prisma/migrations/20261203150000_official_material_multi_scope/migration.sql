ALTER TABLE "official_study_materials" ADD COLUMN "hasScopedCourses" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "official_study_material_scopes" (
  "id" TEXT NOT NULL,
  "materialId" TEXT NOT NULL,
  "regionMajorId" TEXT,
  "regionPublicSubjectId" TEXT,
  CONSTRAINT "official_study_material_scopes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "official_material_scope_exactly_one" CHECK (("regionMajorId" IS NULL) <> ("regionPublicSubjectId" IS NULL)),
  CONSTRAINT "official_material_scope_material_fkey" FOREIGN KEY ("materialId") REFERENCES "official_study_materials"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "official_material_scope_major_fkey" FOREIGN KEY ("regionMajorId") REFERENCES "region_majors"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "official_material_scope_subject_fkey" FOREIGN KEY ("regionPublicSubjectId") REFERENCES "region_public_subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "official_scope_material_major_key" ON "official_study_material_scopes"("materialId", "regionMajorId");
CREATE UNIQUE INDEX "official_scope_material_subject_key" ON "official_study_material_scopes"("materialId", "regionPublicSubjectId");
CREATE INDEX "official_scope_major_idx" ON "official_study_material_scopes"("regionMajorId");
CREATE INDEX "official_scope_subject_idx" ON "official_study_material_scopes"("regionPublicSubjectId");
