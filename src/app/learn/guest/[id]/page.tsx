import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { QuizRunner } from "@/components/quiz-runner";
import { GuestAccountLinks } from "@/components/guest-login-reminder";
import { getCurrentUser } from "@/lib/auth";
import { readCoursePreview, withCoursePreview } from "@/lib/course-preview";
import { getGuestAttempts, getGuestChallenge, isGuestQuestionScored, recordGuestDailyVisit, reserveGuestChallenge } from "@/lib/guest-learning";
import { getLearningPathThemeStyle } from "@/lib/learning-path-theme";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/system-settings";
import { trialSelectionHref } from "@/lib/trial-course-selection";

export default async function GuestChallengePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attempt?: string; restart?: string; preview?: string }>;
}) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const preview = readCoursePreview(query.preview)?.key;
  if (user && !preview) redirect(`/learn/${id}`);

  const access = await getGuestChallenge(id, preview);
  if (!access) redirect("/learn");
  const { challenge, draft, session } = access;
  const quota = await reserveGuestChallenge(access);
  if (quota === "unavailable") redirect(withCoursePreview("/learn", preview));
  if (quota === "limit") {
    const selection = !preview && session.regionId && session.majorId
      ? { regionId: session.regionId, majorId: session.majorId, publicSubjectId: session.publicSubjectId } : null;
    return <main className="flex min-h-dvh items-center justify-center bg-mist px-5 py-10">
      <section className="w-full max-w-lg rounded-2xl bg-white p-8 text-center shadow-card" aria-labelledby="guest-limit-title">
        <h1 id="guest-limit-title" className="text-2xl font-bold text-ink">本课程游客体验已达 3 关</h1>
        <p className="mt-4 text-sm leading-7 text-slate-600">已体验过的关卡可以重复练习。{user ? "请使用账号学习方案继续闯关。" : "登录或注册后可以继续学习。"}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {!user ? <GuestAccountLinks loginHref={trialSelectionHref("/login", selection)} registerHref={trialSelectionHref("/register", selection)} /> : null}
          <Link className="secondary-button min-h-9 px-3 text-sm" href={withCoursePreview(`/learn?course=${challenge.group.key}`, preview)}>返回课程</Link>
          {user ? <Link className="primary-button min-h-9 px-3 text-sm" href="/course-center">进入课程中心</Link> : null}
        </div>
      </section>
    </main>;
  }
  const parsedAttempt = z.string().uuid().safeParse(query.attempt);
  if (parsedAttempt.success) {
    const completed = await prisma.guestChallengeQuiz.findFirst({
      where: { id: parsedAttempt.data, guestSessionId: session.id, syllabusItemId: id, completedAt: { not: null } },
      select: { id: true }
    });
    if (completed) redirect(withCoursePreview(`/learn/${id}/result?sessionId=${completed.id}`, preview));
  }
  if (!draft && !parsedAttempt.success && query.restart !== "1") {
    const latest = await prisma.guestChallengeQuiz.findFirst({
      where: { guestSessionId: session.id, syllabusItemId: id, completedAt: { not: null } },
      orderBy: [{ completedAt: "desc" }, { id: "desc" }],
      select: { id: true }
    });
    if (latest) redirect(withCoursePreview(`/learn/${id}/result?sessionId=${latest.id}`, preview));
  }
  const quizId = draft?.id || (parsedAttempt.success ? parsedAttempt.data : randomUUID());
  if (query.attempt !== quizId) redirect(withCoursePreview(`/learn/guest/${id}?attempt=${quizId}`, preview));
  const attempts = getGuestAttempts(draft);
  const recordedAttempts = Object.fromEntries(attempts.map(({ questionId }) => [questionId, questionId]));
  const questions = challenge.questions;
  const firstUnanswered = questions.findIndex((question) => !recordedAttempts[question.id]);
  const [settings] = await Promise.all([getSystemSettings(["learningPathTheme"]), preview ? Promise.resolve(null) : recordGuestDailyVisit()]);

  return (
    <main className="student-theme-answer-background flex h-dvh flex-col overflow-hidden bg-white" style={getLearningPathThemeStyle(settings.learningPathTheme)}>
      <div className="order-last border-t border-slate-100 bg-surface px-5 py-2 xl:fixed xl:bottom-4 xl:left-4 xl:z-40 xl:border-0 xl:bg-transparent xl:p-0 2xl:bottom-6">
        {!user ? <GuestAccountLinks loginHref={trialSelectionHref("/login", preview ? null : session.majorId ? { ...session, regionId: session.regionId!, majorId: session.majorId } : null)} registerHref={trialSelectionHref("/register", preview ? null : session.majorId ? { ...session, regionId: session.regionId!, majorId: session.majorId } : null)} /> : <span className="text-sm text-slate-600">当前为游客体验，不会更改已有学习方案。</span>}
      </div>
      <QuizRunner
        guestMode
        preview={preview}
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
