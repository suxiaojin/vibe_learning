import type { Prisma } from "@prisma/client";

const studySystems = ["三年制", "专升本-三年制"];
const majorName = "高等数学";

export const henanMathPastExamHref = "/course-center/math-past-exams";
export const henanMathQuestionOrder: Prisma.ExamPaperQuestionOrderByWithRelationInput[] = [
  { sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }
];

export function isHenanThreeYearMath(region: { province: string; studySystem: string }, selectedMajor?: string) {
  return region.province === "河南" && studySystems.includes(region.studySystem) && selectedMajor === majorName;
}

export function henanMathPastExamScope(selection: { userId: string } | { regionId: string; majorId: string }): Prisma.ExamPaperWhereInput {
  const studentProfiles = "userId" in selection ? { some: { userId: selection.userId } } : undefined;
  return {
    ownerType: "major",
    status: "published",
    region: { province: "河南", studySystem: { in: studySystems }, studentProfiles },
    major: { name: majorName, studentProfiles },
    ...("regionId" in selection ? selection : {})
  };
}

export function playableHenanMathPastExamScope(userId: string): Prisma.ExamPaperWhereInput {
  return {
    ...henanMathPastExamScope({ userId }),
    questions: { some: { question: { status: "published" } } }
  };
}
