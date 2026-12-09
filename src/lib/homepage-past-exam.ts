import { prisma } from "@/lib/prisma";

// Match the existing /index catalog, which deliberately includes original
// published papers independently of the course-center visibility flag.
export async function getHomepagePastExamMetadata(id: string) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return null;
  const paper = await prisma.examPaper.findFirst({
    where: { id, paperType: "real_exam", status: "published", isCrossRegionCopy: false, region: { status: "active" } },
    select: {
      id: true, title: true, regionId: true, ownerType: true, publicSubjectId: true, majorId: true, diamondPrice: true,
      region: { select: { province: true, studySystem: true } },
      publicSubject: { select: { name: true, status: true } }, major: { select: { name: true, status: true } },
      _count: { select: { questions: { where: { question: { status: "published" } } } } }
    }
  });
  if (!paper) return null;
  if (paper.ownerType === "public_subject" && paper.publicSubjectId && paper.publicSubject?.status === "published") {
    const binding = await prisma.regionPublicSubject.findUnique({
      where: { regionId_publicSubjectId: { regionId: paper.regionId, publicSubjectId: paper.publicSubjectId } }, select: { id: true }
    });
    return binding ? { ...paper, ownerName: paper.publicSubject.name } : null;
  }
  if (paper.ownerType === "major" && paper.majorId && paper.major?.status === "published") {
    const binding = await prisma.regionMajor.findUnique({
      where: { regionId_majorId: { regionId: paper.regionId, majorId: paper.majorId } }, select: { displayName: true }
    });
    return binding ? { ...paper, ownerName: binding.displayName || paper.major.name } : null;
  }
  return null;
}

export async function getFreeHomepagePastExam(id: string) {
  const metadata = await getHomepagePastExamMetadata(id);
  if (!metadata || metadata.diamondPrice !== 0 || !metadata._count.questions) return null;
  const paper = await prisma.examPaper.findFirst({
    where: {
      id, regionId: metadata.regionId, ownerType: metadata.ownerType,
      publicSubjectId: metadata.publicSubjectId, majorId: metadata.majorId,
      paperType: "real_exam", status: "published", isCrossRegionCopy: false, diamondPrice: 0,
      region: { status: "active" }
    },
    include: { questions: { where: { question: { status: "published" } }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], include: { question: true } } }
  });
  return paper?.questions.length ? { paper, metadata } : null;
}

export function homepagePaperMatchesProfile(
  paper: NonNullable<Awaited<ReturnType<typeof getHomepagePastExamMetadata>>>,
  profile: { regionId: string | null; publicSubjectId: string | null; majorId: string | null } | null
) {
  return Boolean(profile?.regionId === paper.regionId && (paper.ownerType === "major"
    ? profile.majorId === paper.majorId : profile.publicSubjectId === paper.publicSubjectId));
}
