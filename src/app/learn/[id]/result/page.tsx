import type { ReactNode } from "react";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { BookOpenCheck, CheckCircle2, ChevronRight, Circle, Flame, RotateCcw, Star, Trophy, XCircle } from "lucide-react";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ChallengeDifficultyStars } from "@/components/challenge-difficulty-stars";
import { GuestLoginButton } from "@/components/guest-login-reminder";
import { RichTextContent } from "@/components/rich-text-content";
import { ShareToBuddyButton, type ShareCopySuggestion } from "@/components/share-to-buddy-button";
import { StudentPageShell } from "@/components/student-page-shell";
import { WrongQuestionAi } from "@/components/wrong-question-ai";
import type { BuddyShareCard } from "@/lib/buddy-share-cards";
import { getCurrentUser } from "@/lib/auth";
import { StudyActivityTracker } from "@/components/study-activity-tracker";
import { readCoursePreview, withCoursePreview } from "@/lib/course-preview";
import { getGuestAttempts, getGuestLearningPath } from "@/lib/guest-learning";
import { publicQuestionHtml } from "@/lib/guest-question-html";
import { getLearningPathThemeStyle } from "@/lib/learning-path-theme";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/system-settings";
import { findSyllabusPathSection, getSyllabusSectionForStudent } from "@/lib/syllabus-learning";
import { cn } from "@/lib/utils";

type Option = {
  key: string;
  text: string;
};

const sessionSummarySelect = {
  id: true,
  totalCount: true,
  correctCount: true,
  score: true,
  diamondRewardAmount: true,
  completedAt: true,
  updatedAt: true,
  chapterChallengeVersion: {
    select: {
      difficultyRating: true,
      status: true,
      version: true
    }
  },
  attempts: {
    select: {
      gradingStatus: true,
      isCorrect: true,
      selectedAnswer: true
    }
  }
} satisfies Prisma.QuizSessionSelect;

const sessionDetailSelect = {
  attempts: {
    select: {
      id: true,
      questionId: true,
      sessionId: true,
      selectedAnswer: true,
      gradingStatus: true,
      isCorrect: true,
      question: {
        select: {
          stem: true,
          options: true,
          answer: true,
          analysis: true,
          showAnalysis: true,
          showAiExplanation: true
        }
      }
    },
    orderBy: { createdAt: "asc" as const }
  }
} satisfies Prisma.QuizSessionSelect;

type SessionSummary = Prisma.QuizSessionGetPayload<{
  select: typeof sessionSummarySelect;
}>;

type SessionDetail = Prisma.QuizSessionGetPayload<{
  select: typeof sessionDetailSelect;
}>;

type AttemptWithQuestion = SessionDetail["attempts"][number];

const HISTORY_PAGE_SIZE = 6;
const MAX_HISTORY_LIMIT = 60;
const DAY_MS = 24 * 60 * 60 * 1000;
const themedPrimaryButtonClass =
  "success-button bg-[var(--challenge-primary)] hover:bg-[var(--challenge-strong)] focus-visible:ring-[var(--challenge-ring)]";
const themedSecondaryButtonClass =
  "secondary-button hover:border-[var(--challenge-accent)] hover:text-[var(--challenge-accent)] focus-visible:ring-[var(--challenge-ring)]";
const themedAiButtonClass =
  "secondary-button border-[var(--challenge-ring)] text-[var(--challenge-accent)] hover:border-[var(--challenge-accent)] hover:text-[var(--challenge-strong)] focus-visible:ring-[var(--challenge-ring)]";

function coerceOptions(options: Prisma.JsonValue): Option[] {
  if (!Array.isArray(options)) {
    return [];
  }

  return options
    .map((item) => {
      if (typeof item === "object" && item && "key" in item && "text" in item) {
        return { key: String(item.key), text: String(item.text) };
      }
      return null;
    })
    .filter(Boolean) as Option[];
}

function answerText(answer: Prisma.JsonValue) {
  return Array.isArray(answer) ? answer.map(String).join("、") : String(answer || "");
}

const richTextMediaPattern = /<(?:img|table)\b/i;
const richTextWhitespaceEntityPattern = /(?:&nbsp;|&#160;|&#x0*a0;)/gi;

function hasMeaningfulRichText(value: string) {
  if (!value) {
    return false;
  }
  if (richTextMediaPattern.test(value)) {
    return true;
  }
  return value
    .replace(/<[^>]*>/g, "")
    .replace(richTextWhitespaceEntityPattern, "")
    .trim()
    .length > 0;
}

function formatDateTime(date: Date) {
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Shanghai"
  });
}

function formatHistoryDateTime(date: Date) {
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Shanghai"
  });
}

function normalizeHistoryLimit(value?: string) {
  const parsed = Number.parseInt(value || "", 10);
  if (!Number.isFinite(parsed)) {
    return HISTORY_PAGE_SIZE;
  }
  return Math.min(MAX_HISTORY_LIMIT, Math.max(HISTORY_PAGE_SIZE, parsed));
}

function beijingDayIndex(date: Date) {
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return Math.floor(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) / DAY_MS);
}

function historyGroupLabel(date: Date, now: Date) {
  const dayDifference = beijingDayIndex(now) - beijingDayIndex(date);
  if (dayDifference <= 0) {
    return "今天";
  }
  if (dayDifference === 1) {
    return "昨天";
  }
  if (dayDifference <= 7) {
    return "近一周";
  }
  return "更早";
}

function groupHistorySessions(sessions: SessionSummary[]) {
  const now = new Date();
  const groups: Array<{ label: string; sessions: SessionSummary[] }> = [];

  for (const session of sessions) {
    const label = historyGroupLabel(session.completedAt || session.updatedAt, now);
    const currentGroup = groups.at(-1);
    if (currentGroup?.label === label) {
      currentGroup.sessions.push(session);
    } else {
      groups.push({ label, sessions: [session] });
    }
  }

  return groups;
}

function getChallengeNumber(session: SessionSummary) {
  const challenge = session.chapterChallengeVersion;
  return challenge?.status === "published" && challenge.version > 0 ? challenge.version : null;
}

function buildHistoryHref({
  sectionId,
  sessionId,
  historyLimit,
  showDetails,
  preview,
  anchor
}: {
  sectionId: string;
  sessionId: string;
  historyLimit: number;
  showDetails?: boolean;
  preview?: string;
  anchor: string;
}) {
  const query = new URLSearchParams({ sessionId, historyLimit: String(historyLimit) });
  if (showDetails) {
    query.set("details", "1");
  }
  return withCoursePreview(`/learn/${sectionId}/result?${query.toString()}#${anchor}`, preview);
}

async function loadGuestResult(guestId: string, sectionId: string, historyLimit: number, requestedId?: string) {
  const where = { guestSessionId: guestId, syllabusItemId: sectionId, completedAt: { not: null } };
  const parsedId = z.string().uuid().safeParse(requestedId);
  const [rows, count, requested] = await Promise.all([
    prisma.guestChallengeQuiz.findMany({ where, orderBy: [{ completedAt: "desc" }, { id: "desc" }], take: historyLimit + 1 }),
    prisma.guestChallengeQuiz.count({ where }),
    parsedId.success ? prisma.guestChallengeQuiz.findFirst({ where: { ...where, id: parsedId.data } }) : null
  ]);
  const records = requested && !rows.some(({ id }) => id === requested.id) ? [...rows, requested] : rows;
  const versions = await prisma.chapterChallengeVersion.findMany({
    where: { chapterId: sectionId, purpose: "challenge", id: { in: records.map((record) => record.chapterChallengeVersionId) } },
    select: { id: true, version: true, status: true, difficultyRating: true }
  });
  const summaries = new Map<string, SessionSummary>(records.map((record) => [record.id, {
    id: record.id,
    totalCount: record.totalCount,
    correctCount: record.correctCount,
    score: record.score,
    diamondRewardAmount: 0,
    completedAt: record.completedAt,
    updatedAt: record.completedAt || record.startedAt,
    chapterChallengeVersion: versions.find(({ id }) => id === record.chapterChallengeVersionId) || null,
    attempts: getGuestAttempts(record)
  }]));
  return {
    count,
    rows: rows.map(({ id }) => summaries.get(id)!),
    current: requested ? summaries.get(requested.id) || null : null,
    requested,
    found: !requestedId || Boolean(requested)
  };
}

async function loadGuestResultDetails(record: NonNullable<Awaited<ReturnType<typeof loadGuestResult>>["requested"]>): Promise<SessionDetail> {
  const attempts = getGuestAttempts(record);
  const questions = await prisma.question.findMany({
    where: {
      id: { in: attempts.map(({ questionId }) => questionId) },
      status: "published",
      challengeQuestions: { some: { challengeVersion: { id: record.chapterChallengeVersionId, chapterId: record.syllabusItemId, purpose: "challenge", status: "published" } } }
    },
    select: { id: true, ...sessionDetailSelect.attempts.select.question.select }
  });
  const questionsById = new Map(questions.map((question) => [question.id, question]));
  return { attempts: attempts.flatMap((attempt) => {
    const question = questionsById.get(attempt.questionId);
    if (!question) return [];
    return [{
      ...attempt, id: attempt.questionId, sessionId: record.id,
      question: {
        ...question,
        stem: publicQuestionHtml(question.stem),
        options: coerceOptions(question.options).map(({ key, text }) => ({ key, text: publicQuestionHtml(text) })),
        answer: (Array.isArray(question.answer) ? question.answer : [question.answer]).map((answer) => publicQuestionHtml(String(answer ?? ""))),
        analysis: question.showAnalysis ? publicQuestionHtml(question.analysis) : ""
      }
    }];
  }) };
}

export default async function QuizResultPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ sessionId?: string; historyLimit?: string; details?: string; preview?: string }>;
}) {
  const [{ id }, query, account] = await Promise.all([params, searchParams, getCurrentUser()]);
  const preview = readCoursePreview(query?.preview)?.key;
  const user = preview ? null : account;
  const historyLimit = normalizeHistoryLimit(query?.historyLimit);
  const guest = user ? null : await getGuestLearningPath(false, preview);
  const guestResult = guest ? await loadGuestResult(guest.session.id, id, historyLimit, query?.sessionId) : null;
  if (!user && (!guest || !guestResult?.found)) redirect("/learn");
  const [access, sessions, historyCount, chapterChallengeCount, settings] = await Promise.all([
    user ? getSyllabusSectionForStudent(user.id, id) : guest && findSyllabusPathSection(guest.groups, id),
    user ? prisma.quizSession.findMany({
      where: {
        userId: user.id,
        syllabusItemId: id,
        status: "completed"
      },
      select: sessionSummarySelect,
      orderBy: [{ completedAt: "desc" }, { updatedAt: "desc" }],
      take: historyLimit + 1
    }) : guestResult?.rows || [],
    user ? prisma.quizSession.count({
      where: {
        userId: user.id,
        syllabusItemId: id,
        status: "completed"
      }
    }) : guestResult?.count || 0,
    prisma.chapterChallengeVersion.count({
      where: {
        chapterId: id,
        purpose: "challenge",
        status: "published",
        questions: { some: {} }
      }
    }),
    getSystemSettings(["learningPathTheme"])
  ]);

  if (!access) {
    redirect("/learn");
  }
  const quizHref = user ? `/learn/${id}` : `/learn/guest/${id}`;

  const visibleSessions = sessions.slice(0, historyLimit);
  const hasMoreHistory = sessions.length > historyLimit && historyLimit < MAX_HISTORY_LIMIT;
  let currentSession = query?.sessionId
    ? visibleSessions.find((session) => session.id === query.sessionId) || guestResult?.current || null
    : visibleSessions[0] || null;
  if (query?.sessionId && !currentSession && user) {
    currentSession = await prisma.quizSession.findFirst({
      where: {
        OR: [{ id: query.sessionId }, { guestSourceQuizId: query.sessionId }],
        userId: user.id,
        syllabusItemId: id,
        status: "completed"
      },
      select: sessionSummarySelect
    });
  }

  if (!currentSession) {
    return (
      <StudentPageShell active="learn" maxWidthClassName="max-w-5xl">
        <div style={getLearningPathThemeStyle(settings.learningPathTheme)}>
          <section className="panel">
            <h1 className="text-2xl font-semibold text-ink">暂无答题记录</h1>
            <p className="mt-2 text-sm font-medium text-slate-500">完成一次答题后，这里会展示每次作答的对题和错题。</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link className={themedPrimaryButtonClass} href={withCoursePreview(`${quizHref}?restart=1`, preview)}>开始答题</Link>
              <Link className={themedSecondaryButtonClass} href={withCoursePreview(`/learn?course=${access.group.key}&chapter=${access.chapter.id}`, preview)}>返回学习路线</Link>
            </div>
          </section>
        </div>
      </StudentPageShell>
    );
  }

  const gradedAttempts = currentSession.attempts.filter((attempt) => attempt.gradingStatus === "auto_graded");
  const ungradedAttempts = currentSession.attempts.filter((attempt) => attempt.gradingStatus === "ungraded");
  const submittedUngradedCount = ungradedAttempts.filter((attempt) => answerText(attempt.selectedAnswer).trim()).length;
  const total = currentSession.totalCount || gradedAttempts.length;
  const correct = currentSession.correctCount || gradedAttempts.filter((attempt) => attempt.isCorrect).length;
  const hasScoredQuestions = total > 0;
  const score = hasScoredQuestions ? currentSession.score ?? Math.round((correct / total) * 100) : null;
  const scorePercent = score ?? 0;
  const passed = !hasScoredQuestions || scorePercent >= 80;
  const currentChallengeNumber = getChallengeNumber(currentSession);
  const currentChallengeDifficulty = currentSession.chapterChallengeVersion?.difficultyRating;
  const difficultyRating = currentChallengeDifficulty == null ? null : Number(currentChallengeDifficulty);
  const submittedAt = currentSession.completedAt || currentSession.updatedAt;
  const currentChapterIndex = access.course.chapters.findIndex((chapter) => chapter.id === access.chapter.id);
  const hasNextChapterInCourse = currentChapterIndex >= 0 && currentChapterIndex < access.course.chapters.length - 1;
  const resultShareCard = user && hasScoredQuestions
    ? buildResultShareCard({
        chapterTitle: access.chapter.title,
        correct,
        courseTitle: access.course.title,
        diamondRewardAmount: currentSession.diamondRewardAmount,
        difficultyRating,
        passed,
        score: scorePercent,
        sectionTitle: access.section.title,
        submittedAt,
        total
      })
    : null;
  const resultShareContent = passed ? "刚闯关成功，下一关继续保持节奏。" : "刚完成一次闯关复盘，把错题吃透再冲。";
  const resultShareSuggestions = getResultShareSuggestions(passed);
  const historyGroups = groupHistorySessions(visibleSessions);
  const showHistoryDetails = query?.details === "1";
  const detailedSession = showHistoryDetails && user
    ? await prisma.quizSession.findFirst({
        where: {
          id: currentSession.id,
          userId: user.id,
          syllabusItemId: id,
          status: "completed"
        },
        select: sessionDetailSelect
      })
    : showHistoryDetails && guestResult?.requested ? await loadGuestResultDetails(guestResult.requested) : null;
  const nextId = access.group.sectionIds[access.group.sectionIds.indexOf(id) + 1];
  const guestNextSection = guest && nextId ? findSyllabusPathSection(guest.groups, nextId) : null;
  const selectedCorrectAttempts = detailedSession?.attempts.filter(
    (attempt) => attempt.gradingStatus === "auto_graded" && attempt.isCorrect
  ) ?? [];
  const selectedWrongAttempts = detailedSession?.attempts.filter(
    (attempt) => attempt.gradingStatus === "auto_graded" && !attempt.isCorrect
  ) ?? [];
  const selectedUngradedAttempts = detailedSession?.attempts.filter(
    (attempt) => attempt.gradingStatus === "ungraded"
  ) ?? [];
  const nextHistoryLimit = Math.min(MAX_HISTORY_LIMIT, historyLimit + HISTORY_PAGE_SIZE, historyCount);
  const moreHistoryHref = buildHistoryHref({
    sectionId: id,
    sessionId: currentSession.id,
    historyLimit: nextHistoryLimit,
    showDetails: showHistoryDetails,
    preview,
    anchor: "history-records"
  });
  return (
    <StudentPageShell active="learn" maxWidthClassName="max-w-5xl">
      {user && <StudyActivityTracker userId={user.id} />}
      <div style={getLearningPathThemeStyle(settings.learningPathTheme)}>
      <section className={cn("overflow-hidden rounded-panel border bg-surface shadow-card", passed ? "border-success/50" : "border-coral/50")}>
        <div className={passed ? "bg-success p-6 text-white" : "bg-coral p-6 text-white"}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-white/85">{access.course.title} / {access.chapter.title}</p>
              <h1 className="mt-2 text-3xl font-bold leading-tight">
                {!hasScoredQuestions ? "练习完成" : passed ? "闯关成功" : "还差一点"}
              </h1>
              <p className="mt-2 text-sm font-medium text-white/90">
                {hasScoredQuestions ? "本章任一关卡达到80分，即可解锁下一章" : "本次均为主观题，不计分，请对照参考答案复盘"}
              </p>
            </div>
            <span className="grid size-16 place-items-center rounded-2xl border-2 border-white/20 bg-white/15">
              {passed ? <Trophy size={34} /> : <RotateCcw size={34} />}
            </span>
          </div>
        </div>

        <div className="grid gap-4 p-5 sm:grid-cols-3">
          <ResultMetric
            icon={hasScoredQuestions ? <CheckCircle2 size={22} /> : <BookOpenCheck size={22} />}
            label={hasScoredQuestions ? "客观题正确" : "主观题"}
            value={hasScoredQuestions ? `${correct}/${total}` : `${submittedUngradedCount}/${ungradedAttempts.length} 题已提交`}
            tone={passed ? "success" : "danger"}
          />
          <ResultMetric
            icon={<Star size={22} />}
            label="本关难度"
            value={<ChallengeDifficultyStars value={difficultyRating} />}
            tone="sky"
          />
          <ResultMetric
            icon={<Flame size={22} />}
            label="本章关卡"
            value={currentChallengeNumber ? `${currentChallengeNumber}/${chapterChallengeCount}` : "历史关卡"}
            tone={passed ? "success" : "danger"}
          />
        </div>

        <div className="px-5 pb-5">
          {hasScoredQuestions ? (
            <div className="h-3 rounded-full bg-slate-100">
              <div className={passed ? "h-3 rounded-full bg-success" : "h-3 rounded-full bg-coral"} style={{ width: `${scorePercent}%` }} />
            </div>
          ) : null}
          <p className="mt-3 text-sm font-semibold text-slate-600">
            {!hasScoredQuestions
              ? "主观题答案已记录，不影响成绩和章节解锁"
              : passed
              ? hasNextChapterInCourse
                ? "闯关成功，返回学习路线进入下一章"
                : "闯关成功，已完成本课程全部章节"
              : "还差一点，再练一次"}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link className={themedPrimaryButtonClass} href={withCoursePreview(`${quizHref}?restart=1&fromSessionId=${currentSession.id}`, preview)}>再练一次</Link>
            {guest && <GuestLoginButton className={`${themedSecondaryButtonClass} min-h-12`} message="登录后可分享到一起上岸">一起上岸</GuestLoginButton>}
            {resultShareCard ? (
              <ShareToBuddyButton
                buttonClassName={`${themedSecondaryButtonClass} min-h-12`}
                buttonLabel="一起上岸"
                contentSuggestions={resultShareSuggestions}
                copyContext={passed ? "quiz_passed" : "quiz_failed"}
                defaultContent={resultShareContent}
                shareCard={resultShareCard}
                sourceLabel="闯关结果"
              />
            ) : null}
            <Link className={themedSecondaryButtonClass} href={withCoursePreview(`/learn?course=${access.group.key}&chapter=${access.chapter.id}`, preview)}>返回学习路线</Link>
            {guestNextSection && !guestNextSection.locked && passed && <Link className={themedPrimaryButtonClass} href={withCoursePreview(`/learn/guest/${nextId}`, preview)}>继续下一关</Link>}
          </div>
        </div>
      </section>

      <section className="mt-6 scroll-mt-6" id="history-records">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-ink">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="text-[var(--challenge-accent)]" size={20} />
            <h2 className="text-xl font-semibold">历史答题记录</h2>
          </span>
          <span className="text-sm font-semibold text-slate-400">共 {historyCount} 次</span>
        </div>

        <div className="mt-5 space-y-5">
          {historyGroups.map((group, groupIndex) => (
            <div className="grid gap-3 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-5" key={group.label}>
              <div className="relative flex items-start gap-2 pt-3 text-sm font-semibold text-slate-600 sm:justify-end">
                <span>{group.label}</span>
                <Circle className="relative z-10 shrink-0 fill-mist text-slate-500" size={16} strokeWidth={2.5} />
                {groupIndex < historyGroups.length - 1 ? (
                  <span className="absolute bottom-[-2rem] right-[7px] top-7 hidden w-px bg-slate-300 sm:block" aria-hidden="true" />
                ) : null}
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {group.sessions.map((session) => (
                  <HistorySessionCard
                    currentSessionId={currentSession.id}
                    guest={Boolean(guest)}
                    historyLimit={historyLimit}
                    preview={preview}
                    key={session.id}
                    sectionId={id}
                    session={session}
                    showHistoryDetails={showHistoryDetails}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        {hasMoreHistory ? (
          <div className="mt-6 flex justify-center">
            <Link className={`${themedSecondaryButtonClass} min-w-48`} href={moreHistoryHref}>查看更多记录</Link>
          </div>
        ) : null}
      </section>

      {showHistoryDetails ? (
        <section className="panel mt-6 scroll-mt-6" id="history-detail">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-soft pb-4">
            <div>
              <p className="text-xs font-semibold text-[var(--challenge-accent)]">答题详情</p>
              <h2 className="mt-1 text-xl font-semibold text-ink">{formatDateTime(submittedAt)}</h2>
              <p className="mt-1 text-sm font-semibold text-slate-500">
                正确 {selectedCorrectAttempts.length} 题，错误 {selectedWrongAttempts.length} 题
                {selectedUngradedAttempts.length > 0 ? `，主观题 ${selectedUngradedAttempts.length} 题不计分` : ""}
              </p>
            </div>
          </div>

          <AttemptGroup attempts={selectedCorrectAttempts} guest={Boolean(guest)} title="做对的题" tone="correct" />
          <AttemptGroup attempts={selectedWrongAttempts} guest={Boolean(guest)} title="做错的题" tone="wrong" />
          {selectedUngradedAttempts.length > 0 ? (
            <AttemptGroup attempts={selectedUngradedAttempts} guest={Boolean(guest)} title="主观题（不计分）" tone="ungraded" />
          ) : null}
        </section>
      ) : null}
      </div>
    </StudentPageShell>
  );
}

function HistorySessionCard({
  session,
  guest,
  currentSessionId,
  sectionId,
  historyLimit,
  preview,
  showHistoryDetails
}: {
  session: SessionSummary;
  guest: boolean;
  currentSessionId: string;
  sectionId: string;
  historyLimit: number;
  preview?: string;
  showHistoryDetails: boolean;
}) {
  const gradedAttempts = session.attempts.filter((attempt) => attempt.gradingStatus === "auto_graded");
  const ungradedCount = session.attempts.filter((attempt) => attempt.gradingStatus === "ungraded").length;
  const correctCount = session.correctCount || gradedAttempts.filter((attempt) => attempt.isCorrect).length;
  const totalCount = session.totalCount || gradedAttempts.length;
  const wrongCount = Math.max(0, totalCount - correctCount);
  const hasScoredQuestions = totalCount > 0;
  const score = hasScoredQuestions ? session.score ?? Math.round((correctCount / totalCount) * 100) : null;
  const scorePercent = Math.max(0, Math.min(100, score ?? 0));
  const passed = !hasScoredQuestions || scorePercent >= 80;
  const isCurrent = session.id === currentSessionId;
  const detailsExpanded = isCurrent && showHistoryDetails;
  const challengeNumber = getChallengeNumber(session);
  const completedAt = session.completedAt || session.updatedAt;
  const detailsHref = buildHistoryHref({
    sectionId,
    sessionId: session.id,
    historyLimit,
    preview,
    showDetails: !detailsExpanded,
    anchor: detailsExpanded ? "history-records" : "history-detail"
  });

  return (
    <article
      className={cn(
        "relative min-h-32 cursor-pointer rounded-panel border bg-surface p-4 transition hover:-translate-y-0.5 hover:shadow-card",
        isCurrent ? "border-[var(--challenge-primary)] ring-1 ring-[var(--challenge-ring)]" : "border-border-soft"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-slate-600">{formatHistoryDateTime(completedAt)}</p>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="badge bg-[var(--challenge-icon-muted)] text-[var(--challenge-accent)]">AI解释</span>
          {challengeNumber && guest ? <span className="badge bg-sky-50 text-sky-500">关卡 {challengeNumber}</span> : challengeNumber ? (
            <Link
              aria-label={`重做关卡${challengeNumber}`}
              className="badge relative z-10 bg-sky-50 text-sky-500 transition hover:bg-sky-100 hover:text-sky-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--challenge-ring)]"
              href={`/learn/${sectionId}?restart=1&redoSessionId=${session.id}`}
            >
              重做关卡{challengeNumber}
            </Link>
          ) : (
            <span className="badge bg-sky-50 text-sky-500">历史关卡</span>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div className="min-w-0">
          <p className={cn("text-2xl font-bold leading-none", passed ? "text-success-strong" : "text-coral")}>
            {hasScoredQuestions ? `${scorePercent} 分` : "已完成"}
          </p>
          <p className="mt-2 text-sm font-semibold text-slate-600">
            {hasScoredQuestions ? `正确 ${correctCount} 题 · 错误 ${wrongCount} 题` : `主观题 ${ungradedCount} 题 · 不计分`}
            {hasScoredQuestions && ungradedCount > 0 ? ` · 主观题 ${ungradedCount} 题不计分` : ""}
          </p>
          {hasScoredQuestions ? (
            <div
              aria-label={`本次答题得分 ${scorePercent}%`}
              aria-valuemax={100}
              aria-valuemin={0}
              aria-valuenow={scorePercent}
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
            >
              <div className={cn("h-full rounded-full", passed ? "bg-success" : "bg-coral")} style={{ width: `${scorePercent}%` }} />
            </div>
          ) : null}
        </div>

        <Link
          aria-controls="history-detail"
          aria-expanded={detailsExpanded}
          aria-label={`${detailsExpanded ? "收起" : "查看"} ${formatHistoryDateTime(completedAt)} 的答题详情`}
          className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-slate-700 transition after:absolute after:inset-0 after:content-[''] hover:text-[var(--challenge-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--challenge-ring)]"
          href={detailsHref}
        >
          {detailsExpanded ? "收起详情" : "查看详情"}
          <ChevronRight className={cn("transition-transform", detailsExpanded && "-rotate-90")} size={16} />
        </Link>
      </div>
    </article>
  );
}

function AttemptGroup({
  attempts,
  guest,
  title,
  tone
}: {
  attempts: AttemptWithQuestion[];
  guest: boolean;
  title: string;
  tone: "correct" | "wrong" | "ungraded";
}) {
  return (
    <section className="mt-5">
      <div className={cn("flex items-center gap-2", tone === "correct" ? "text-success-strong" : tone === "wrong" ? "text-coral" : "text-[var(--challenge-accent)]")}>
        {tone === "correct" ? <CheckCircle2 size={18} /> : tone === "wrong" ? <XCircle size={18} /> : <BookOpenCheck size={18} />}
        <h4 className="font-semibold">{title}</h4>
      </div>
      {attempts.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-mist px-4 py-3 text-sm font-medium text-slate-500">暂无</p>
      ) : (
        <div className="mt-3 space-y-4">
          {attempts.map((attempt) => (
            <AttemptCard key={attempt.id} attempt={attempt} guest={guest} tone={tone} />
          ))}
        </div>
      )}
    </section>
  );
}

function AttemptCard({
  attempt,
  guest,
  tone
}: {
  attempt: AttemptWithQuestion;
  guest: boolean;
  tone: "correct" | "wrong" | "ungraded";
}) {
  const options = coerceOptions(attempt.question.options);
  const ungraded = tone === "ungraded";
  return (
    <article className="rounded-panel border border-border-soft bg-surface p-4">
      <div role="heading" aria-level={3} className="text-lg font-bold leading-relaxed">
        <RichTextContent className="whitespace-pre-wrap" value={attempt.question.stem} zoomable />
      </div>
      <div className="mt-4 grid gap-2">
        {options.map((option) => (
          <div key={option.key} className="rounded-xl border border-border-soft bg-surface px-4 py-3 text-sm leading-6">
            <span className="font-semibold">{option.key}.</span>
            <RichTextContent className="inline" value={option.text} zoomable />
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <p className={cn("whitespace-pre-wrap rounded-xl p-4", tone === "correct" ? "bg-success-muted text-success-strong" : tone === "wrong" ? "bg-coral/10 text-coral" : "bg-slate-50 text-ink")}>
          <span className="font-semibold">你的答案：</span>{answerText(attempt.selectedAnswer) || "未作答"}
        </p>
        <div className="rounded-xl bg-[var(--challenge-muted)] p-4 text-[var(--challenge-accent)]">
          <span className="font-semibold">{ungraded ? "参考答案：" : "正确答案："}</span>
          <RichTextContent className="leading-6" value={answerText(attempt.question.answer)} zoomable />
        </div>
      </div>
      {attempt.question.showAnalysis && hasMeaningfulRichText(attempt.question.analysis) ? (
        <div className="mt-3 rounded-xl bg-mist p-4">
          <p className="text-xs font-semibold text-slate-500">解析</p>
          <RichTextContent className="mt-2 block text-sm leading-6 text-slate-700" value={attempt.question.analysis} zoomable />
        </div>
      ) : null}
      {attempt.question.showAiExplanation && guest ? <div className="mt-3">
        <GuestLoginButton className={themedAiButtonClass} message="登录后可使用 AI 解释">AI解释</GuestLoginButton>
      </div> : attempt.question.showAiExplanation ? (
        <WrongQuestionAi
          buttonClassName={themedAiButtonClass}
          followUpButtonClassName={themedPrimaryButtonClass}
          questionId={attempt.questionId}
          sessionId={attempt.sessionId || undefined}
        />
      ) : null}
    </article>
  );
}

function buildResultShareCard({
  chapterTitle,
  correct,
  courseTitle,
  diamondRewardAmount,
  difficultyRating,
  passed,
  score,
  sectionTitle,
  submittedAt,
  total
}: {
  chapterTitle: string;
  correct: number;
  courseTitle: string;
  diamondRewardAmount: number;
  difficultyRating: number | null;
  passed: boolean;
  score: number;
  sectionTitle: string;
  submittedAt: Date;
  total: number;
}): BuddyShareCard {
  return {
    type: "quiz_result_card",
    chapterTitle: clipShareText(chapterTitle, 32),
    correct,
    courseTitle: clipShareText(courseTitle, 32),
    diamondRewardAmount,
    difficultyRating,
    passed,
    score,
    sectionTitle: clipShareText(sectionTitle, 42),
    submittedAtLabel: formatDateTime(submittedAt),
    total
  };
}

function getResultShareSuggestions(passed: boolean): ShareCopySuggestion[] {
  if (passed) {
    return [
      { label: "继续冲", content: "刚闯关成功，下一关继续保持节奏。" },
      { label: "满血通关", content: "这关顺利拿下，今天的学习进度继续推进。" },
      { label: "打卡记录", content: "完成一关，给今天的学习打个卡。" }
    ];
  }
  return [
    { label: "复盘再战", content: "刚完成一次闯关复盘，把错题吃透再冲。" },
    { label: "错题提醒", content: "这关还差一点，先把薄弱点标出来。" },
    { label: "稳住节奏", content: "没关系，复盘完再来一次，节奏不能乱。" }
  ];
}

function clipShareText(value: string, maxLength: number) {
  const textValue = value.replace(/\s+/g, " ").trim();
  return textValue.length > maxLength ? `${textValue.slice(0, maxLength)}...` : textValue;
}

function ResultMetric({
  icon,
  label,
  value,
  tone
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  tone: "success" | "danger" | "sky";
}) {
  const toneClass = {
    success: "bg-success-muted text-success-strong",
    danger: "bg-coral/10 text-coral",
    sky: "bg-sky-50 text-sky-500"
  }[tone];

  return (
    <div className="flex items-center gap-3 rounded-xl border border-border-soft bg-surface p-4">
      <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${toneClass}`}>{icon}</span>
      <div>
        <p className="text-xs font-bold text-slate-400">{label}</p>
        <p className="mt-1 text-lg font-semibold text-ink">{value}</p>
      </div>
    </div>
  );
}
