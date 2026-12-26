"use server";

import { getCurrentUser } from "@/lib/auth";
import { revalidatePastExamLists } from "@/lib/past-exam-new-badge";
import { getPastExamOffer, PastExamPurchaseError, type PastExamEntry } from "@/lib/past-exam-purchase";
import { prisma } from "@/lib/prisma";

export async function markPastExamNewBadgeRead(paperId: string, version: number, courseKey: "major" | "public_subject", entry?: PastExamEntry) {
  const user = await getCurrentUser();
  if (!user || typeof paperId !== "string" || !paperId || !Number.isSafeInteger(version) || version < 0 ||
    (courseKey !== "major" && courseKey !== "public_subject") ||
    (entry !== undefined && !(entry === "henan_english" && courseKey === "public_subject") && !(entry === "henan_math" && courseKey === "major"))) return;

  try {
    const offer = await getPastExamOffer(user.id, courseKey, paperId, undefined, entry);
    if (offer.requiresPurchase) return;
  } catch (error) {
    if (error instanceof PastExamPurchaseError) return;
    throw error;
  }

  const paper = await prisma.examPaper.findFirst({
    where: { id: paperId, isNew: true, newBadgeVersion: version },
    select: { id: true }
  });
  if (paper) {
    await prisma.examPaperNewBadgeRead.createMany({
      data: { paperId, userId: user.id, version },
      skipDuplicates: true
    });
  }
  revalidatePastExamLists();
}
