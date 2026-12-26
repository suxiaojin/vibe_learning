import { revalidatePath } from "next/cache";

export function pastExamNewBadgeReads(userId?: string) {
  return {
    where: { userId: userId ?? { in: [] } },
    select: { version: true },
    orderBy: { version: "desc" as const },
    take: 1
  };
}

export function pastExamNewBadgeSelect(userId?: string) {
  return { isNew: true, newBadgeVersion: true, newBadgeReads: pastExamNewBadgeReads(userId) } as const;
}

export function unreadPastExamBadgeVersion(paper: { isNew: boolean; newBadgeVersion: number; newBadgeReads: { version: number }[] }) {
  return paper.isNew && paper.newBadgeReads[0]?.version !== paper.newBadgeVersion ? paper.newBadgeVersion : undefined;
}

export function revalidatePastExamLists() {
  revalidatePath("/mock-tests/special");
  revalidatePath("/course-center/english-past-exams");
  revalidatePath("/course-center/math-past-exams");
  revalidatePath("/course-center");
}
