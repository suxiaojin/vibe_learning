import type { Prisma } from "@prisma/client";
import { pastExamNewBadgeReads } from "@/lib/past-exam-new-badge";
import { prisma } from "@/lib/prisma";

const henanEnglishRegion = { province: "河南" };
const henanEnglishStudySystems = ["三年制", "专升本-三年制"];
const henanEnglishSubjectName = "公共英语";

export function isHenanThreeYearEnglish(region: { province: string; studySystem: string }, subjectName?: string) {
  return region.province === henanEnglishRegion.province &&
    henanEnglishStudySystems.includes(region.studySystem) &&
    subjectName === henanEnglishSubjectName;
}

export function henanEnglishPastExamScope(userId: string): Prisma.ExamPaperWhereInput {
  return {
    ownerType: "public_subject",
    status: "published",
    region: { ...henanEnglishRegion, studySystem: { in: henanEnglishStudySystems }, studentProfiles: { some: { userId } } },
    publicSubject: { name: henanEnglishSubjectName, studentProfiles: { some: { userId } } },
    questions: { some: { question: { status: "published" } } }
  };
}

export function getHenanEnglishPastExam(userId: string, paperId: string) {
  return prisma.examPaper.findFirst({
    where: {
      ...henanEnglishPastExamScope(userId),
      id: paperId,
      OR: [{ diamondPrice: 0 }, { purchases: { some: { userId } } }]
    },
    include: {
      newBadgeReads: pastExamNewBadgeReads(userId),
      questions: {
        where: { question: { status: "published" } },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        include: { question: true }
      }
    }
  });
}
