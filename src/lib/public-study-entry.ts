import { hasCompletedFoundationProfile } from "@/lib/foundation";
import { prisma } from "@/lib/prisma";
import { getStudyProjectOffer, StudyProjectAccessError } from "@/lib/study-project-access";

export type PublicStudyKind = "official" | "ai";

export async function getPublicStudyEntry(kind: PublicStudyKind, id: string, userId?: string) {
  const href = kind === "official" ? `/study-buddy/materials/${encodeURIComponent(id)}` : `/study-buddy/${encodeURIComponent(id)}`;
  if (kind === "official") {
    const material = await prisma.officialStudyMaterial.findFirst({
      where: { id, visibility: "public", fileStatus: "ready", deletedAt: null },
      select: { diamondPrice: true, hasScopedCourses: true, majorId: true, publicSubjectId: true }
    });
    if (!material) return { action: "unavailable" as const, href };
    if (!userId) return { action: material.diamondPrice === 0 ? "open" as const : "login" as const, href };
    const completed = await hasCompletedFoundationProfile(userId);
    if (!completed && material.diamondPrice === 0) return { action: "open" as const, href };
    if (!completed && (material.hasScopedCourses || material.majorId || material.publicSubjectId)) return { action: "setup" as const, href };
    try { await getStudyProjectOffer(userId, kind, id); return { action: "open" as const, href }; }
    catch (error) { if (error instanceof StudyProjectAccessError) return { action: "mismatch" as const, href }; throw error; }
  }
  const project = await prisma.aiStudyProject.findFirst({
    where: { id, deletedAt: null, visibility: "public", OR: [
      { canonicalProjectId: null, status: "ready" },
      { canonicalProjectId: null, partProjects: { some: { deletedAt: null } }, learningReadyAt: { not: null }, tasks: { some: { type: "generate_cards", status: "succeeded" } } },
      { canonicalProjectId: { not: null }, learningReadyAt: { not: null }, tasks: { some: { type: "generate_cards", status: "succeeded" } }, canonicalProject: { is: { visibility: "public", deletedAt: null } } }
    ] },
    select: { diamondPrice: true, canonicalProject: { select: { diamondPrice: true, visibility: true, deletedAt: true } } }
  });
  if (!project) return { action: "unavailable" as const, href };
  const price = project.canonicalProject?.diamondPrice ?? project.diamondPrice;
  if (!userId && price > 0) return { action: "login" as const, href };
  return { action: "open" as const, href };
}
