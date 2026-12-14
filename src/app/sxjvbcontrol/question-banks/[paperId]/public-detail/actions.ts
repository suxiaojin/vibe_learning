"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isPastExamSelectedForHomepage } from "@/lib/public-past-exam";
import { publicPastExamPath } from "@/lib/public-past-exam-path";

class StalePastExamPreview extends Error {}

export async function savePublicPastExamDetail(form: FormData) {
  await requireAdmin();
  const paperId = form.get("paperId");
  if (typeof paperId !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(paperId)) notFound();
  const adminPath = `/sxjvbcontrol/question-banks/${encodeURIComponent(paperId)}/public-detail`;
  const rawDescription = form.get("description");
  if (typeof rawDescription !== "string" || rawDescription.trim().length > 1000) redirect(`${adminPath}?error=description`);

  try {
    await prisma.$transaction(async (tx) => {
      // Share the settings-row lock with homepage selection changes.
      const { homepageContent } = await tx.systemSetting.upsert({
        where: { id: "default" }, create: { id: "default" }, update: { updatedAt: new Date() },
        select: { homepageContent: true }
      });
      const paper = await tx.examPaper.findFirst({
        where: { id: paperId, paperType: "real_exam", isCrossRegionCopy: false },
        select: { id: true, regionId: true, ownerType: true, publicSubjectId: true, majorId: true }
      });
      if (!paper) notFound();

      const questions = await tx.examPaperQuestion.findMany({
        where: { paperId, question: { status: "published" } },
        select: {
          id: true, publicPreviewQuestionUpdatedAt: true, publicPreviewAnalysis: true,
          question: { select: { updatedAt: true } }
        }
      });
      const rows = new Map(questions.map((row) => [row.id, row]));
      const approved = new Set<string>();
      for (const [name, value] of form) {
        if (!name.startsWith("preview-") || value === "private") continue;
        const row = rows.get(name.slice("preview-".length));
        if (!row || typeof value !== "string") throw new StalePastExamPreview();
        const revision = row.question.updatedAt.toISOString();
        const includeAnalysis = value === `analysis:${revision}`;
        if (!includeAnalysis && value !== `stem:${revision}`) throw new StalePastExamPreview();
        approved.add(row.id);

        if (row.publicPreviewQuestionUpdatedAt?.getTime() !== row.question.updatedAt.getTime() || row.publicPreviewAnalysis !== includeAnalysis) {
          await tx.examPaperQuestion.update({
            where: { id: row.id },
            data: { publicPreviewQuestionUpdatedAt: row.question.updatedAt, publicPreviewAnalysis: includeAnalysis }
          });
        }
      }
      await tx.examPaperQuestion.updateMany({
        where: { paperId, id: { notIn: [...approved] }, publicPreviewQuestionUpdatedAt: { not: null } },
        data: { publicPreviewQuestionUpdatedAt: null, publicPreviewAnalysis: false }
      });
      await tx.examPaper.update({
        where: { id: paperId },
        data: {
          description: rawDescription.trim() || null,
          publicDetailPublished: form.get("published") === "on" || isPastExamSelectedForHomepage(homepageContent, paper)
        }
      });
    });
  } catch (error) {
    if (error instanceof StalePastExamPreview) redirect(`${adminPath}?error=stale`);
    throw error;
  }

  revalidatePath(publicPastExamPath(paperId));
  revalidatePath("/sitemap.xml");
  revalidatePath(adminPath);
  redirect(`${adminPath}?saved=1`);
}
