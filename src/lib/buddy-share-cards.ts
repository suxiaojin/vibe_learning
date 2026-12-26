import { sanitizeNotificationHtml } from "@/lib/notifications";
import { readWeeklyShareCard, type WeeklyShareCard } from "@/lib/weekly-share";

export type BuddyShareType = BuddyShareCard["type"];

export type BuddyQuestionShareCard = {
  type: "question_card";
  correctAnswer: string;
  indexLabel: string;
  questionTypeLabel: string;
  selectedAnswer: string;
  sourceTitle?: string;
  title: string;
  wasCorrect: boolean;
};

export type BuddyQuizResultShareCard = {
  type: "quiz_result_card";
  chapterTitle: string;
  correct: number;
  courseTitle: string;
  diamondRewardAmount: number;
  difficultyRating?: number | null;
  passed: boolean;
  score: number;
  sectionTitle: string;
  submittedAtLabel: string;
  total: number;
};

export type BuddyActiveLearningDay = {
  count: number;
  future?: boolean;
  key: string;
  level: number;
};

export type BuddyActiveLearningShareCard = {
  type: "active_learning_card";
  activeDays?: number;
  currentStreakDays?: number;
  longestStreakDays?: number;
  monthAttemptCount: number;
  nextLabel?: string;
  peakDailyAttemptCount?: number;
  remaining?: number;
  totalAttempts: number;
  weeks: BuddyActiveLearningDay[][];
};

export type BuddyAiStudyQaShareCard = {
  type: "ai_study_qa_card";
  question: string;
  answer: string;
  materialTitle?: string;
  nodeTitle?: string;
};

export type BuddyShareCard = BuddyQuestionShareCard | BuddyQuizResultShareCard | BuddyActiveLearningShareCard | BuddyAiStudyQaShareCard | WeeklyShareCard;

const maxTextLength = 140;
const maxWeeks = 40;
const maxDaysPerWeek = 7;

export function normalizeBuddyShareInput(input: unknown): BuddyShareCard | null {
  if (!isRecord(input)) {
    return null;
  }

  if (input.type === "weekly_report_card") return readWeeklyShareCard(input);

  if (input.type === "question_card") {
    const title = cleanQuestionTitle(input.title);
    if (!title) {
      return null;
    }
    return {
      type: "question_card",
      correctAnswer: cleanRichText(input.correctAnswer) || "未记录",
      indexLabel: cleanText(input.indexLabel, 30) || "题目",
      questionTypeLabel: cleanText(input.questionTypeLabel, 30) || "练习题",
      selectedAnswer: cleanRichText(input.selectedAnswer) || "未选择",
      sourceTitle: cleanText(input.sourceTitle, 60) || undefined,
      title,
      wasCorrect: Boolean(input.wasCorrect)
    };
  }

  if (input.type === "quiz_result_card") {
    const sectionTitle = cleanText(input.sectionTitle, 80);
    const hasDifficultyRating = Object.prototype.hasOwnProperty.call(input, "difficultyRating");
    if (!sectionTitle) {
      return null;
    }
    return {
      type: "quiz_result_card",
      chapterTitle: cleanText(input.chapterTitle, 50) || "章节",
      correct: nonNegativeInteger(input.correct),
      courseTitle: cleanText(input.courseTitle, 50) || "课程",
      diamondRewardAmount: nonNegativeInteger(input.diamondRewardAmount),
      ...(hasDifficultyRating ? { difficultyRating: normalizeDifficultyRating(input.difficultyRating) } : {}),
      passed: Boolean(input.passed),
      score: clampInteger(input.score, 0, 100),
      sectionTitle,
      submittedAtLabel: cleanText(input.submittedAtLabel, 40) || "",
      total: Math.max(1, nonNegativeInteger(input.total))
    };
  }

  if (input.type === "active_learning_card") {
    const weeks = normalizeWeeks(input.weeks);
    if (weeks.length === 0) {
      return null;
    }
    return {
      type: "active_learning_card",
      activeDays: optionalNonNegativeInteger(input.activeDays),
      currentStreakDays: optionalNonNegativeInteger(input.currentStreakDays),
      longestStreakDays: optionalNonNegativeInteger(input.longestStreakDays),
      monthAttemptCount: nonNegativeInteger(input.monthAttemptCount),
      nextLabel: cleanText(input.nextLabel, 30) || undefined,
      peakDailyAttemptCount: optionalNonNegativeInteger(input.peakDailyAttemptCount),
      remaining: optionalNonNegativeInteger(input.remaining),
      totalAttempts: nonNegativeInteger(input.totalAttempts),
      weeks
    };
  }

  if (input.type === "ai_study_qa_card") {
    const question = cleanPlainText(input.question, 1_000);
    const answer = cleanPlainText(input.answer, 20_000);
    if (!question || !answer) {
      return null;
    }
    return {
      type: "ai_study_qa_card",
      question,
      answer,
      materialTitle: cleanText(input.materialTitle, 180) || undefined,
      nodeTitle: cleanText(input.nodeTitle, 140) || undefined
    };
  }

  return null;
}

function cleanPlainText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.replace(/\u0000/g, "").trim().slice(0, maxLength) : "";
}

function cleanText(value: unknown, maxLength = maxTextLength) {
  const text = typeof value === "string" || typeof value === "number"
    ? String(value).replace(/\s+/g, " ").trim()
    : "";
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

function cleanRichText(value: unknown) {
  const text = typeof value === "string" || typeof value === "number"
    ? String(value).replace(/\u0000/g, "").trim()
    : "";
  if (!text) {
    return "";
  }
  return /<\/?[a-z][\s\S]*>/i.test(text) ? sanitizeNotificationHtml(text) : text;
}

function cleanQuestionTitle(value: unknown) {
  const text = typeof value === "string" || typeof value === "number"
    ? String(value).replace(/\u0000/g, "").trim()
    : "";
  if (!text) {
    return "";
  }
  if (/<\/?[a-z][\s\S]*>/i.test(text)) {
    return sanitizeNotificationHtml(text);
  }
  return text.length > 92 ? `${text.slice(0, 92)}...` : text;
}

function normalizeWeeks(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.slice(-maxWeeks).map((week) => {
    if (!Array.isArray(week)) {
      return [];
    }
    return week.slice(0, maxDaysPerWeek).map((day) => {
      const record = isRecord(day) ? day : {};
      return {
        count: nonNegativeInteger(record.count),
        future: Boolean(record.future),
        key: cleanText(record.key, 12),
        level: clampInteger(record.level, 0, 4)
      };
    });
  }).filter((week) => week.length > 0);
}

function nonNegativeInteger(value: unknown) {
  return clampInteger(value, 0, Number.MAX_SAFE_INTEGER);
}

function optionalNonNegativeInteger(value: unknown) {
  return value === undefined || value === null || value === ""
    ? undefined
    : nonNegativeInteger(value);
}

function normalizeDifficultyRating(value: unknown) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 5 && Number.isInteger(parsed * 2)
    ? parsed
    : null;
}

function clampInteger(value: unknown, min: number, max: number) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
