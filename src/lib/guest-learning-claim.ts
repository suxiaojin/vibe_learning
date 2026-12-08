import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { clearGuestLearningCookie, clearGuestPreviewCookies, getGuestAttempts, lockGuestLearning, readGuestPreviewSessionIds, readGuestSessionId } from "@/lib/guest-learning";
import { prisma } from "@/lib/prisma";
import { grantDailyActiveReward } from "@/lib/rewards";

export async function tryClaimGuestLearning(userId: string, clearCookie = false) {
  const guestId = await readGuestSessionId();
  const previewIds = clearCookie ? await readGuestPreviewSessionIds() : [];
  const ids = [...new Set([...(guestId ? [guestId] : []), ...previewIds])];
  if (!ids.length) return;

  try {
    await prisma.$transaction(async (db) => { for (const id of ids) await claimGuestLearning(db, id, userId); }, { timeout: 20_000 });
    if (clearCookie) {
      await clearGuestLearningCookie();
      await clearGuestPreviewCookies();
    }
  } catch (error) {
    console.error("Failed to sync guest learning progress", error);
  }
}

export async function claimGuestLearning(
  db: Prisma.TransactionClient,
  guestId: string,
  userId: string,
  forRegistration = false
) {
  if (!await lockGuestLearning(db, guestId)) return;
  const quizzes = await db.guestChallengeQuiz.findMany({
    where: { guestSessionId: guestId, completedAt: forRegistration ? undefined : { not: null } },
    orderBy: [{ completedAt: "asc" }, { startedAt: "asc" }, { id: "asc" }]
  });

  for (const quiz of quizzes) {
    const section = await db.syllabusItem.findUnique({
      where: { id: quiz.syllabusItemId }, select: { id: true }
    });
    if (!section && !forRegistration) continue;

    const version = section ? await db.chapterChallengeVersion.findFirst({
      where: { id: quiz.chapterChallengeVersionId, chapterId: section.id, purpose: "challenge" },
      select: { id: true }
    }) : null;
    const attempts = getGuestAttempts(quiz);
    const existingQuestions = await db.question.findMany({
      where: { id: { in: attempts.map((attempt) => attempt.questionId) } },
      select: { id: true }
    });
    const existingQuestionIds = new Set(existingQuestions.map((question) => question.id));
    const imported = attempts.filter((attempt) => existingQuestionIds.has(attempt.questionId));
    const session = section && (quiz.completedAt || (version && imported.length > 0)) ? await db.quizSession.create({
      data: {
        guestSourceQuizId: quiz.id,
        userId,
        syllabusItemId: section.id,
        chapterChallengeVersionId: version?.id,
        status: quiz.completedAt ? "completed" : "in_progress",
        score: quiz.score,
        correctCount: quiz.correctCount,
        totalCount: quiz.totalCount,
        currentIndex: quiz.completedAt ? attempts.length : imported.length,
        startedAt: quiz.startedAt,
        createdAt: quiz.startedAt,
        completedAt: quiz.completedAt
      },
      select: { id: true }
    }) : null;
    await db.questionAttempt.createMany({
      data: imported.map(({ answeredAt, ...attempt }) => ({
        ...attempt, userId, sessionId: session?.id, createdAt: new Date(answeredAt)
      }))
    });

    for (const { questionId, answeredAt } of imported.filter((attempt) =>
      attempt.gradingStatus === "auto_graded" && !attempt.isCorrect
    )) {
      const lastWrongAt = new Date(answeredAt);
      await db.wrongQuestion.upsert({
        where: { userId_questionId: { userId, questionId } },
        create: { userId, questionId, lastWrongAt, createdAt: lastWrongAt },
        update: { wrongCount: { increment: 1 } }
      });
      await db.wrongQuestion.updateMany({
        where: { userId, questionId, lastWrongAt: { lte: lastWrongAt } },
        data: { lastWrongAt, status: "active" }
      });
    }

    if (section && quiz.completedAt) {
      const status = quiz.passed ? "passed" : "unlocked";
      const passedAt = quiz.passed ? quiz.completedAt : null;
      await db.$executeRaw`
        INSERT INTO "user_syllabus_progress" ("id", "userId", "syllabusItemId", "status", "bestScore", "passedAt", "updatedAt")
        VALUES (${randomUUID()}, ${userId}, ${section.id}, ${status}::"ProgressStatus", ${quiz.score ?? 0}, ${passedAt}, CURRENT_TIMESTAMP)
        ON CONFLICT ("userId", "syllabusItemId") DO UPDATE SET
          "status" = CASE WHEN "user_syllabus_progress"."status" = 'passed' THEN 'passed' ELSE EXCLUDED."status" END,
          "bestScore" = GREATEST("user_syllabus_progress"."bestScore", EXCLUDED."bestScore"),
          "passedAt" = COALESCE("user_syllabus_progress"."passedAt", EXCLUDED."passedAt"),
          "updatedAt" = CURRENT_TIMESTAMP
      `;
    }
  }

  if (forRegistration) {
    const dailyLogins = await db.guestDailyLogin.findMany({ where: { guestSessionId: guestId }, orderBy: { occurredOn: "asc" } });
    for (const { metadata, ...reward } of dailyLogins) {
      if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new Error("Invalid guest daily login metadata");
      await grantDailyActiveReward(db, userId, { ...reward, metadata });
    }
  }
  await db.guestLearningSession.delete({ where: { id: guestId } });
}
