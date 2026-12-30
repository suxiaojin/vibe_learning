"use client";

import { GuestLoginButton } from "@/components/guest-login-reminder";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Heart, Loader2, X, XCircle } from "lucide-react";
import { QuestionTypeBadge } from "@/components/question-type-badge";
import { RichTextContent } from "@/components/rich-text-content";
import { ShareToBuddyButton, type ShareCopySuggestion } from "@/components/share-to-buddy-button";
import type { BuddyShareCard } from "@/lib/buddy-share-cards";
import {
  getQuestionBankTypeLabel,
  isQuestionBankAutoGradedForOwner,
  isQuestionBankRichAnswerQuestionType,
  type QuestionBankEditableQuestionType
} from "@/lib/question-bank-types";
import { cn } from "@/lib/utils";
import { withCoursePreview } from "@/lib/course-preview";

type Question = {
  id: string;
  type: QuestionBankEditableQuestionType;
  fillBlankScored: boolean;
  stem: string;
  options: unknown;
  source: string;
  questionBank?: {
    id: string;
    title: string;
    year: number | null;
    paperType: string;
  } | null;
};

type Option = {
  key: string;
  text: string;
};

type CheckState = "idle" | "correct" | "wrong" | "ungraded";

type RecordedAttempt = {
  id: string;
  selectedAnswer: unknown;
  isCorrect: boolean;
  gradingStatus: "auto_graded" | "ungraded";
  correctAnswer: unknown;
};

const text = {
  empty: "\u8fd9\u4e2a\u77e5\u8bc6\u70b9\u8fd8\u6ca1\u6709\u53d1\u5e03\u9898\u76ee\uff0c\u8bf7\u5148\u5728\u540e\u53f0\u5f55\u5165\u9898\u76ee\u3002",
  loading: "\u9898\u76ee\u52a0\u8f7d\u4e2d...",
  loadFailed: "\u9898\u76ee\u52a0\u8f7d\u5931\u8d25\uff0c\u8bf7\u8fd4\u56de\u5b66\u4e60\u9875\u91cd\u8bd5\u3002",
  exit: "\u9000\u51fa\u7ec3\u4e60",
  exitConfirm: "\u786e\u8ba4\u9000\u51fa\u672c\u6b21\u7ec3\u4e60\uff1f",
  question: "\u9898",
  previous: "\u4e0a\u4e00\u9898",
  skip: "\u8df3\u8fc7",
  check: "\u68c0\u67e5",
  submitAnswer: "\u63d0\u4ea4\u7b54\u6848",
  done: "\u5b8c\u6210",
  continue: "\u7ee7\u7eed",
  correct: "\u7b54\u5bf9\u4e86\uff01",
  wrong: "\u8fd9\u9898\u7b54\u9519\u4e86",
  submitted: "\u7b54\u6848\u5df2\u63d0\u4ea4",
  ungradedHint: "\u4e3b\u89c2\u9898\u4e0d\u8ba1\u5206\uff0c\u8bf7\u5bf9\u7167\u53c2\u8003\u7b54\u6848\u590d\u76d8",
  objectiveScore: "\u5ba2\u89c2\u9898\u7b54\u5bf9",
  notScored: "\u4e3b\u89c2\u9898\u4e0d\u8ba1\u5206",
  rightAnswer: "\u6b63\u786e\u7b54\u6848\uff1a",
  yourAnswer: "\u4f60\u7684\u7b54\u6848",
  referenceAnswer: "\u53c2\u8003\u7b54\u6848",
  viewReferenceAnswer: "\u8bf7\u5bf9\u7167\u4f60\u7684\u7b54\u6848\u548c\u53c2\u8003\u7b54\u6848",
  source: "\u9898\u5e93\uff1a"
};

const quizActionButtonClass =
  "inline-flex min-h-12 w-36 items-center justify-center gap-2 rounded-xl border-b-4 border-[var(--challenge-strong)] bg-[var(--challenge-primary)] px-5 py-2 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[var(--challenge-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--challenge-ring)] disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-400";
const quizSecondaryButtonClass =
  "secondary-button hover:border-[var(--challenge-accent)] hover:text-[var(--challenge-accent)] focus-visible:ring-[var(--challenge-ring)]";

function coerceOptions(options: unknown): Option[] {
  if (Array.isArray(options)) {
    return options
      .map((item) => {
        if (typeof item === "object" && item && "key" in item && "text" in item) {
          return { key: String(item.key), text: String(item.text) };
        }
        return null;
      })
      .filter(Boolean) as Option[];
  }
  return [];
}

function normalizeAnswer(value: unknown) {
  const array = Array.isArray(value) ? value : [value];
  return array
    .map((item) => String(item).trim())
    .filter(Boolean)
    .sort();
}

function answerText(answer: unknown) {
  return normalizeAnswer(answer).join("\u3001");
}

export function QuizRunner({
  guestMode = false,
  preview,
  initialCorrectCount = 0,
  initialIndex = 0,
  initialRecordedAttempts = {},
  initialScoredTotal,
  initialTotal,
  ownerName,
  ownerType,
  sectionId,
  sessionId
}: {
  guestMode?: boolean;
  preview?: string;
  initialCorrectCount?: number;
  initialIndex?: number;
  initialRecordedAttempts?: Record<string, string>;
  initialScoredTotal: number;
  initialTotal: number;
  ownerName: string;
  ownerType: "public_subject" | "major";
  sectionId: string;
  sessionId: string;
}) {
  const router = useRouter();
  const sectionPath = guestMode ? "/api/learning/guest" : "/api/learning/sections";
  const questionPath = `${sectionPath}/${encodeURIComponent(sectionId)}${guestMode ? "" : "/questions"}`;
  const richAnswerFeedbackRef = useRef<HTMLDivElement | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [current, setCurrent] = useState<Question | null>(null);
  const [totalQuestions, setTotalQuestions] = useState(initialTotal);
  const [correctCount, setCorrectCount] = useState(initialCorrectCount);
  const [checkedQuestionIds, setCheckedQuestionIds] = useState<Set<string>>(() => new Set(Object.keys(initialRecordedAttempts)));
  const [correctAnswer, setCorrectAnswer] = useState<unknown>(null);
  const [checkState, setCheckState] = useState<CheckState>("idle");
  const [questionLoading, setQuestionLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [guestActionError, setGuestActionError] = useState("");
  const [completionResultPath, setCompletionResultPath] = useState<string | null>(null);
  const [pendingRichAnswerScrollQuestionId, setPendingRichAnswerScrollQuestionId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadQuestion() {
      setQuestionLoading(true);
      setLoadError(false);
      setGuestActionError("");
      setCheckState("idle");
      setCorrectAnswer(null);

      try {
        const response = await fetch(withCoursePreview(`${questionPath}?index=${currentIndex}&sessionId=${encodeURIComponent(sessionId)}`, preview), {
          cache: "no-store"
        });
        const payload = await response.json();
        if (!response.ok || !payload.ok) {
          throw new Error(payload.error?.message || text.loadFailed);
        }
        if (cancelled) {
          return;
        }
        const question = payload.data.question as Question;
        const recordedAttempt = (payload.data.attempt || null) as RecordedAttempt | null;
        setCurrent(question);
        setTotalQuestions(payload.data.total || initialTotal);
        if (recordedAttempt) {
          setAnswers((currentAnswers) => ({
            ...currentAnswers,
            [question.id]: normalizeAnswer(recordedAttempt.selectedAnswer)
          }));
          setCheckedQuestionIds((value) => new Set(value).add(question.id));
          setCorrectAnswer(recordedAttempt.correctAnswer);
          setCheckState(
            recordedAttempt.gradingStatus === "ungraded"
              ? "ungraded"
              : recordedAttempt.isCorrect
                ? "correct"
                : "wrong"
          );
        }
      } catch {
        if (!cancelled) {
          setCurrent(null);
          setLoadError(true);
        }
      } finally {
        if (!cancelled) {
          setQuestionLoading(false);
        }
      }
    }

    void loadQuestion();
    return () => {
      cancelled = true;
    };
  }, [currentIndex, initialTotal, questionPath, sessionId, preview]);

  const isRichAnswerQuestion = Boolean(current && isQuestionBankRichAnswerQuestionType(current.type));
  const isSubjectiveQuestion = Boolean(current && !isQuestionBankAutoGradedForOwner(
    current.type,
    ownerType,
    ownerName,
    current.fillBlankScored
  ));

  useEffect(() => {
    if (!pendingRichAnswerScrollQuestionId || pendingRichAnswerScrollQuestionId !== current?.id || checkState === "idle") {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      richAnswerFeedbackRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      setPendingRichAnswerScrollQuestionId(null);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [checkState, current?.id, pendingRichAnswerScrollQuestionId]);

  const selected = current ? answers[current.id] || [] : [];
  const progressPercent = initialScoredTotal > 0
    ? Math.max(0, Math.min(100, (correctCount / initialScoredTotal) * 100))
    : 0;
  const canCheck = Boolean(current && selected.length > 0 && checkState === "idle" && !checking && !questionLoading);
  const canGoPrevious = currentIndex > 0 && !checking && !loading && !questionLoading;
  const isLast = currentIndex >= totalQuestions - 1;

  const options = useMemo(() => coerceOptions(current?.options), [current]);
  const questionTypeLabel = current ? questionTypeText(current.type) : "";
  const sourceTitle = current?.questionBank?.title || current?.source || "";
  const shareShowsAnswer = checkState !== "idle";
  const questionShareCard = !guestMode && current
    ? buildQuestionShareCard({
        correctAnswer: shareShowsAnswer ? correctAnswer : ["\u7b54\u9898\u540e\u663e\u793a"],
        currentIndex,
        options,
        questionTypeLabel,
        selected,
        sourceTitle,
        stem: current.stem,
        totalQuestions,
        wasCorrect: checkState === "correct"
      })
    : undefined;
  const questionShareContent = checkState === "correct"
    ? "这道题我做对了，考点挺典型。"
    : "这道题我想听听大家怎么理解。";
  const questionShareSuggestions = getQuestionShareSuggestions(checkState);

  function toggleAnswer(question: Question, key: string) {
    if (checkState !== "idle") {
      return;
    }
    setAnswers((currentAnswers) => {
      const previous = currentAnswers[question.id] || [];
      if (question.type === "multiple_choice") {
        const next = previous.includes(key) ? previous.filter((item) => item !== key) : [...previous, key];
        return { ...currentAnswers, [question.id]: next };
      }
      return { ...currentAnswers, [question.id]: [key] };
    });
  }

  function updateTextAnswer(question: Question, value: string) {
    if (checkState !== "idle") {
      return;
    }
    setAnswers((currentAnswers) => ({ ...currentAnswers, [question.id]: value.trim() ? [value] : [] }));
  }

  async function checkAnswer() {
    if (!current || !canCheck) {
      return;
    }

    setChecking(true);
    setGuestActionError("");
    try {
      const response = await fetch(withCoursePreview(guestMode ? questionPath : `${questionPath}/check`, preview), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: current.id, answer: selected, sessionId, ...(guestMode && { action: "check" }) })
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error?.message || text.loadFailed);
      }

      const gradingStatus = payload.data.gradingStatus === "ungraded" ? "ungraded" : "auto_graded";
      const correct = gradingStatus === "auto_graded" && Boolean(payload.data.correct);
      setCorrectAnswer(payload.data.correctAnswer);
      setCheckState(gradingStatus === "ungraded" ? "ungraded" : correct ? "correct" : "wrong");
      if (gradingStatus === "ungraded") {
        setPendingRichAnswerScrollQuestionId(current.id);
      }
      if (typeof payload.data.attemptId === "string") {
      }
      if (typeof payload.data.resultPath === "string") {
        setCompletionResultPath(payload.data.resultPath);
      }
      if (gradingStatus === "auto_graded" && correct && !checkedQuestionIds.has(current.id)) {
        setCorrectCount((value) => value + 1);
      }
      setCheckedQuestionIds((value) => new Set(value).add(current.id));
    } catch (error) {
      if (guestMode) setGuestActionError(error instanceof Error ? error.message : text.loadFailed);
      else setLoadError(true);
    } finally {
      setChecking(false);
    }
  }

  async function finish() {
    setLoading(true);
    setGuestActionError("");
    try {
      const response = await fetch(withCoursePreview(guestMode ? questionPath : "/api/progress/submit", preview), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(guestMode ? { action: "finish", sessionId } : { sectionId, answers, sessionId })
      });
      const payload = await response.json();
      const resultPath = payload.data?.resultPath || payload.resultPath;
      if (response.ok && resultPath) {
        router.push(resultPath);
        return;
      }
      if (guestMode) setGuestActionError(payload.error?.message || text.loadFailed);
      else setLoadError(true);
    } catch {
      if (guestMode) setGuestActionError(text.loadFailed);
      else setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  function nextQuestion() {
    if (completionResultPath) {
      router.push(completionResultPath);
      return;
    }
    if (isLast) {
      void finish();
      return;
    }
    setCurrentIndex((value) => value + 1);
  }

  function previousQuestion() {
    if (!canGoPrevious) {
      return;
    }
    setCurrentIndex((value) => Math.max(0, value - 1));
  }

  function skipQuestion() {
    if (isLast) {
      void finish();
      return;
    }
    setCurrentIndex((value) => value + 1);
  }

  if (questionLoading && !current) {
    return <div className="mx-auto mt-10 max-w-3xl text-slate-600">{text.loading}</div>;
  }

  if (loadError) {
    return <div className="mx-auto mt-10 max-w-3xl text-slate-600">{text.loadFailed}</div>;
  }

  if (totalQuestions === 0 || !current) {
    return <div className="mx-auto mt-10 max-w-3xl text-slate-600">{text.empty}</div>;
  }

  return (
    <section className={cn("student-theme-answer-background flex flex-col overflow-hidden bg-surface", guestMode ? "min-h-0 flex-1 lg:h-dvh" : "h-dvh")}>
      <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-5 py-6 sm:gap-5">
        <button
          className="grid size-11 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-[var(--challenge-muted)] hover:text-[var(--challenge-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--challenge-ring)]"
          type="button"
          aria-label={text.exit}
          onClick={() => {
            if (window.confirm(text.exitConfirm)) {
              router.push((guestMode && completionResultPath) || withCoursePreview("/learn", preview));
            }
          }}
        >
          <X size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <div
            className="h-4 overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-label={initialScoredTotal > 0 ? text.objectiveScore : text.notScored}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
            aria-valuetext={initialScoredTotal > 0 ? `${text.objectiveScore} ${correctCount}/${initialScoredTotal}` : text.notScored}
          >
            <div className="h-full rounded-full bg-success transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
        <div className={cn("flex shrink-0 items-center gap-2 text-sm font-semibold", initialScoredTotal > 0 ? "text-coral" : "text-slate-500")}>
          {initialScoredTotal > 0 ? <Heart size={22} fill="currentColor" aria-hidden="true" /> : null}
          {initialScoredTotal > 0 ? `${correctCount}/${initialScoredTotal}` : text.notScored}
        </div>
      </div>

      <article
        className={cn(
          "mx-auto flex w-full flex-1 flex-col overflow-y-auto px-5 py-5",
          isSubjectiveQuestion && checkState !== "idle" ? "max-w-5xl justify-start" : "max-w-3xl justify-center"
        )}
      >
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-semibold">
          <span className="text-slate-500">{text.question} {currentIndex + 1} / {totalQuestions}</span>
          <QuestionTypeBadge type={current.type} label={questionTypeLabel} />
          {sourceTitle ? (
            <span className="max-w-full truncate rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500" title={sourceTitle}>
              {text.source}{sourceTitle}
            </span>
          ) : null}
        </p>
        <div role="heading" aria-level={3} className="mt-3 text-xl font-semibold leading-snug text-ink">
          <RichTextContent className="whitespace-pre-wrap" value={current.stem} zoomable />
        </div>

        {isSubjectiveQuestion && checkState !== "idle" ? (
          <div ref={richAnswerFeedbackRef} className="mt-6 grid gap-5 lg:grid-cols-2 lg:items-start">
            <section aria-labelledby={`student-answer-${current.id}`}>
              <h4 id={`student-answer-${current.id}`} className="text-base font-semibold text-ink">
                {text.yourAnswer}
              </h4>
              <div
                className={cn(
                  "mt-3 min-h-36 rounded-xl border-2 px-5 py-4 text-base font-medium leading-8 text-ink",
                  checkState === "ungraded"
                    ? "border-[var(--challenge-ring)] bg-[var(--challenge-muted)]"
                    : checkState === "correct"
                      ? "border-success bg-success-muted"
                      : "border-coral bg-coral/10"
                )}
              >
                <p className="whitespace-pre-wrap break-words">{selected[0]}</p>
              </div>
            </section>
            <section aria-labelledby={`reference-answer-${current.id}`}>
              <h4 id={`reference-answer-${current.id}`} className="text-base font-semibold text-[var(--challenge-accent)]">
                {text.referenceAnswer}
              </h4>
              <div className="mt-3 min-h-36 rounded-xl border border-[var(--challenge-ring)] bg-[var(--challenge-muted)] px-5 py-4 text-ink">
                <RichTextContent className="text-base leading-8" value={answerText(correctAnswer) || "\u6682\u65e0\u53c2\u8003\u7b54\u6848"} zoomable />
              </div>
            </section>
          </div>
        ) : current.type === "fill_blank" || isQuestionBankRichAnswerQuestionType(current.type) ? (
          <div className="mt-6">
            {current.type === "fill_blank" ? (
              <input
                aria-label="请输入答案"
                autoComplete="off"
                className={cn(
                  "min-h-14 w-full rounded-xl border-2 bg-surface px-5 py-3 text-base font-bold outline-none transition placeholder:font-medium placeholder:text-slate-400",
                  checkState === "correct"
                    ? "border-success bg-success-muted"
                    : checkState === "wrong"
                      ? "border-coral bg-coral/10"
                      : "border-border-soft focus:border-[var(--challenge-primary)] focus:ring-4 focus:ring-[var(--challenge-ring)]"
                )}
                disabled={checkState !== "idle"}
                maxLength={guestMode ? 10_000 : undefined}
                placeholder="请输入答案"
                type="text"
                value={selected[0] || ""}
                onChange={(event) => updateTextAnswer(current, event.target.value)}
              />
            ) : (
              <textarea
                aria-label="请输入你的作答"
                className={cn(
                  "min-h-36 w-full resize-y rounded-xl border-2 bg-surface px-5 py-4 text-base font-medium leading-7 outline-none transition placeholder:text-slate-400",
                  checkState === "correct"
                    ? "border-success bg-success-muted"
                    : checkState === "wrong"
                      ? "border-coral bg-coral/10"
                      : "border-border-soft focus:border-[var(--challenge-primary)] focus:ring-4 focus:ring-[var(--challenge-ring)]"
                )}
                disabled={checkState !== "idle"}
                maxLength={guestMode ? 10_000 : undefined}
                placeholder="请输入你的作答"
                rows={6}
                value={selected[0] || ""}
                onChange={(event) => updateTextAnswer(current, event.target.value)}
              />
            )}
          </div>
        ) : (
          <div className="mt-6 grid gap-3">
            {options.map((option) => {
              const active = selected.includes(option.key);
              const correctOption = checkState !== "idle" && normalizeAnswer(correctAnswer).includes(option.key);
              return (
                <button
                  key={option.key}
                  className={cn(
                    "min-h-14 rounded-xl border-2 px-5 py-3 text-left text-base font-bold transition",
                    correctOption
                      ? "border-success bg-success-muted text-ink"
                      : checkState === "wrong" && active
                        ? "border-coral bg-coral/10 text-coral"
                        : active
                          ? "border-[var(--challenge-primary)] bg-[var(--challenge-muted)] text-ink"
                          : "border-border-soft bg-surface hover:border-[var(--challenge-primary)]"
                  )}
                  type="button"
                  disabled={checkState !== "idle"}
                  onClick={() => toggleAnswer(current, option.key)}
                >
                  <span className="mr-2 text-slate-400">{option.key}.</span>
                  <RichTextContent className="inline" inline value={option.text} zoomable />
                </button>
              );
            })}
          </div>
        )}

      </article>

      <div
        className={cn(
          "border-t border-border-soft px-5 py-4",
          checkState === "correct"
            ? "bg-success-muted"
            : checkState === "wrong"
              ? "bg-coral/10"
              : checkState === "ungraded"
                ? "bg-[var(--challenge-muted)]"
                : "student-theme-answer-background bg-surface"
        )}
      >
        {guestActionError && <p className="mx-auto max-w-5xl py-2 text-sm text-coral" role="alert">{guestActionError}</p>}
        <div className="mx-auto flex min-h-16 w-full max-w-5xl flex-wrap items-center justify-between gap-4">
          {checkState === "idle" ? (
            <div className="flex flex-wrap items-center gap-2">
              <button className={quizSecondaryButtonClass} type="button" disabled={!canGoPrevious} onClick={previousQuestion}>
                {text.previous}
              </button>
              <button className={quizSecondaryButtonClass} type="button" disabled={loading || checking || questionLoading} onClick={skipQuestion}>
                {text.skip}
              </button>
            </div>
          ) : (
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <button className={quizSecondaryButtonClass} type="button" disabled={!canGoPrevious} onClick={previousQuestion}>
                {text.previous}
              </button>
              <div
                className={cn(
                  "flex min-w-0 items-center gap-3",
                  checkState === "correct" ? "text-success-strong" : checkState === "wrong" ? "text-coral" : "text-[var(--challenge-accent)]"
                )}
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface">
                  {checkState === "wrong" ? <XCircle size={26} /> : <CheckCircle2 size={26} />}
                </span>
                <div className="min-w-0">
                  <p className="text-lg font-semibold">
                    {checkState === "correct" ? text.correct : checkState === "wrong" ? text.wrong : text.submitted}
                  </p>
                  {checkState === "wrong" ? (
                    <p className={cn("text-sm font-semibold", !isRichAnswerQuestion && "truncate")}>
                      {isRichAnswerQuestion ? (
                        text.viewReferenceAnswer
                      ) : (
                        <>
                          <span>{text.rightAnswer}</span>
                          <RichTextContent className="inline" inline value={answerText(correctAnswer)} zoomable />
                        </>
                      )}
                    </p>
                  ) : checkState === "ungraded" ? <p className="text-sm font-semibold">{text.ungradedHint}</p> : null}
                </div>
              </div>
            </div>
          )}

          <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
            {guestMode && checkState !== "idle" ? (
              <GuestLoginButton className="secondary-button min-h-12" message="登录后可分享题目">分享</GuestLoginButton>
            ) : checkState !== "idle" ? (
              <ShareToBuddyButton
                buttonClassName="min-h-12 rounded-xl border-surface bg-surface px-4 shadow-sm hover:border-surface"
                buttonLabel="分享"
                contentSuggestions={questionShareSuggestions}
                copyContext={checkState === "correct" ? "question_correct" : checkState === "wrong" ? "question_wrong" : undefined}
                defaultContent={questionShareContent}
                shareCard={questionShareCard}
                sourceLabel={`题 ${currentIndex + 1} / ${totalQuestions}`}
              />
            ) : null}

            {checkState === "idle" ? (
              <button
                className={quizActionButtonClass}
                type="button"
                disabled={!canCheck}
                onClick={checkAnswer}
              >
                {checking ? <Loader2 className="animate-spin" size={18} /> : null}
                {isSubjectiveQuestion ? text.submitAnswer : text.check}
              </button>
            ) : (
              <button
                className={quizActionButtonClass}
                type="button"
                disabled={loading}
                onClick={nextQuestion}
              >
                {loading ? <Loader2 className="animate-spin" size={18} /> : <CheckCircle2 size={18} />}
                {isLast || completionResultPath ? text.done : text.continue}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function questionTypeText(type: Question["type"]) {
  return getQuestionBankTypeLabel(type);
}

function buildQuestionShareCard({
  correctAnswer,
  currentIndex,
  options,
  questionTypeLabel,
  selected,
  sourceTitle,
  stem,
  totalQuestions,
  wasCorrect
}: {
  correctAnswer: unknown;
  currentIndex: number;
  options: Option[];
  questionTypeLabel: string;
  selected: string[];
  sourceTitle: string;
  stem: string;
  totalQuestions: number;
  wasCorrect: boolean;
}): BuddyShareCard {
  const selectedText = selected.length > 0 ? answerDetailText(selected, options) : "未选择";
  return {
    type: "question_card",
    correctAnswer: answerDetailText(correctAnswer, options) || "未记录",
    indexLabel: `题 ${currentIndex + 1}/${totalQuestions}`,
    questionTypeLabel,
    selectedAnswer: selectedText,
    sourceTitle: sourceTitle ? clipShareText(sourceTitle, 42) : undefined,
    title: stem,
    wasCorrect
  };
}

function answerDetailText(answer: unknown, options: Option[]) {
  const optionTextByKey = new Map(options.map((option) => [option.key, option.text]));
  return normalizeAnswer(answer)
    .map((item) => {
      const optionText = optionTextByKey.get(item);
      return optionText || item;
    })
    .join("；");
}

function getQuestionShareSuggestions(checkState: CheckState): ShareCopySuggestion[] {
  if (checkState === "correct") {
    return [
      { label: "考点典型", content: "这道题我做对了，考点挺典型。" },
      { label: "高频收藏", content: "刷到一道高频感很强的题，分享给大家一起记。" },
      { label: "复习提醒", content: "这个知识点容易混，顺手做个复习标记。" }
    ];
  }
  if (checkState === "wrong") {
    return [
      { label: "求助讨论", content: "这道题我想听听大家怎么理解。" },
      { label: "错题复盘", content: "这题踩坑了，先发出来做个错题复盘。" },
      { label: "想听思路", content: "我的思路可能偏了，有没有同学讲讲这题怎么想？" }
    ];
  }
  return [];
}

function clipShareText(value: string, maxLength: number) {
  const textValue = value.replace(/\s+/g, " ").trim();
  return textValue.length > maxLength ? `${textValue.slice(0, maxLength)}...` : textValue;
}
