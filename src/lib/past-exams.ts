import { getStudentFoundationProfile } from "@/lib/foundation";
import type { Prisma } from "@prisma/client";
import { henanMathQuestionOrder, playableHenanMathPastExamScope } from "@/lib/henan-math-past-exams";
import { pastExamNewBadgeSelect } from "@/lib/past-exam-new-badge";
import { prisma } from "@/lib/prisma";
import type { LearningOwnerType } from "@/lib/syllabus-learning";
import { pastExamScope } from "@/lib/past-exam-purchase";

export async function listPastExamSummaries(where: Prisma.ExamPaperWhereInput) {
  const papers = await prisma.examPaper.findMany({
    where,
    orderBy: [{ year: { sort: "desc", nulls: "last" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      title: true,
      diamondPrice: true,
      isNew: true,
      _count: { select: { questions: { where: { question: { status: "published" } } } } }
    }
  });
  return papers.map(({ _count, isNew, ...paper }) => ({ ...paper, showNew: isNew, questionCount: _count.questions }));
}

// The student's region and chosen course are authoritative for both listing and access.
export async function getPastExams(userId: string, courseKey: LearningOwnerType, paperId?: string, entry?: "henan_math") {
  const profile = await getStudentFoundationProfile(userId);
  const ownerId = courseKey === "major" ? profile?.majorId : profile?.publicSubjectId;
  const ownerName = courseKey === "major" ? profile?.major?.name : profile?.publicSubject?.name;
  if (!profile?.regionId || !ownerId || !ownerName || (entry && courseKey !== "major")) return { ownerName: null, papers: [] };
  const papers = await prisma.examPaper.findMany({
    where: {
      ...(entry ? playableHenanMathPastExamScope(userId) : await pastExamScope(userId, courseKey)),
      ...(paperId ? { AND: [{ OR: [{ diamondPrice: 0 }, { purchases: { some: { userId } } }] }] } : {}),
      ...(paperId ? { id: paperId } : {}),
      ...(courseKey === "major" ? { majorId: ownerId } : { publicSubjectId: ownerId })
    },
    orderBy: [{ year: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true, title: true, year: true, diamondPrice: true, questionTypeConfig: true,
      ...pastExamNewBadgeSelect(userId),
      purchases: { where: { userId }, select: { id: true }, take: 1 },
      questions: {
        where: { question: { status: "published" } },
        orderBy: entry ? henanMathQuestionOrder : [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { score: true, question: { select: {
          id: true, type: true, stem: true, options: true, answer: true, analysis: true,
          showAnalysis: true, showAiExplanation: true, fillBlankScored: true
        } } }
      }
    }
  });
  return { ownerName, papers: papers.filter((paper) => paper.questions.length > 0) };
}
