import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { QuizRunner } from "@/components/quiz-runner";
import { GuestAccountLinks } from "@/components/guest-login-reminder";
import { getCurrentUser } from "@/lib/auth";
import { getGuestAttempts, getGuestChallenge, isGuestQuestionScored, recordGuestDailyVisit } from "@/lib/guest-learning";
import { getLearningPathThemeStyle } from "@/lib/learning-path-theme";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/system-settings";
import { trialSelectionHref } from "@/lib/trial-course-selection";

export default async function GuestChallengePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attempt?: string; restart?: string }>;
}) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  if (user) redirect(`/learn/${id}`);

  const access = await getGuestChallenge(id);
  if (!access) redirect("/learn");
  const { challenge, draft, session } = access;
  const parsedAttempt = z.string().uuid().safeParse(query.attempt);
  if (parsedAttempt.success) {
    const completed = await prisma.guestChallengeQuiz.findFirst({
      where: { id: parsedAttempt.data, guestSessionId: session.id, syllabusItemId: id, completedAt: { not: null } },
      select: { id: true }
    });
    if (completed) redirect(`/learn/${id}/result?sessionId=${completed.id}`);
  }
  if (!draft && !parsedAttempt.success && query.restart !== "1") {
    const latest = await prisma.guestChallengeQuiz.findFirst({
      where: { guestSessionId: session.id, syllabusItemId: id, completedAt: { not: null } },
      orderBy: [{ completedAt: "desc" }, { id: "desc" }],
      select: { id: true }
    });
    if (latest) redirect(`/learn/${id}/result?sessionId=${latest.id}`);
  }
  const quizId = draft?.id || (parsedAttempt.success ? parsedAttempt.data : randomUUID());
  if (query.attempt !== quizId) redirect(`/learn/guest/${id}?attempt=${quizId}`);
  const attempts = getGuestAttempts(draft);
  const recordedAttempts = Object.fromEntries(attempts.map(({ questionId }) => [questionId, questionId]));
  const questions = challenge.questions;
  const firstUnanswered = questions.findIndex((question) => !recordedAttempts[question.id]);
  const [settings] = await Promise.all([getSystemSettings(["learningPathTheme"]), recordGuestDailyVisit()]);

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-white" style={getLearningPathThemeStyle(settings.learningPathTheme)}>
      <div className="order-last border-t border-slate-100 bg-surface px-5 py-2 xl:fixed xl:bottom-4 xl:left-4 xl:z-40 xl:border-0 xl:bg-transparent xl:p-0 2xl:bottom-6">
        <GuestAccountLinks loginHref={trialSelectionHref("/login", session)} registerHref={trialSelectionHref("/register", session)} />
      </div>
      <QuizRunner
        guestMode
        initialCorrectCount={attempts.filter((attempt) => attempt.isCorrect).length}
        initialIndex={firstUnanswered < 0 ? questions.length - 1 : firstUnanswered}
        initialRecordedAttempts={recordedAttempts}
        initialScoredTotal={questions.filter((question) => isGuestQuestionScored(challenge, question)).length}
        initialTotal={questions.length}
        ownerName={challenge.group.name}
        ownerType={challenge.group.key}
        sectionId={id}
        sessionId={quizId}
      />
    </main>
  );
}
