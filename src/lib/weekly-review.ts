import sanitizeHtml from "sanitize-html";
import { prisma } from "@/lib/prisma";
import { isRealQuestionBankTitle } from "@/lib/question-bank-source";
import { isQuestionBankAutoGradedForOwner } from "@/lib/question-bank-types";
import { richTextToAiText } from "@/lib/rich-text-plain";
import { getSyllabusSectionForStudent } from "@/lib/syllabus-learning";

type ReviewDetail = {
  stem: string;
  options: { key: string; text: string; correct: boolean }[];
  analysis: string;
  link: string;
};

// Do not clip a question or silently remove meaningful content such as figures and equations.
function plain(value: unknown, limit: number) {
  if (typeof value !== "string" || value.length > 10_000 ||
      /<(?:img|svg|video|table|math|script|style|iframe)\b|\$\$|\\[([]/i.test(value)) return "";
  const clean = sanitizeHtml(value, { allowedTags: ["sub", "sup", "br", "p", "div"], allowedAttributes: {} });
  const text = richTextToAiText(clean).replace(/\s+/g, " ").trim();
  return text.length <= limit && !/[<>]/.test(text) ? text : "";
}

/** Recheck access on each view. Never save the returned content in a report snapshot. */
export async function getReviewDetail(userId: string, questionId: string, end: Date): Promise<ReviewDetail | null> {
  if (!userId || !questionId || !Number.isFinite(+end)) return null;
  const latest = await prisma.questionAttempt.findFirst({
    where: {
      userId, questionId, gradingStatus: "auto_graded", createdAt: { lt: end },
      user: { role: "student", status: "active" }
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { createdAt: true, sessionId: true }
  });
  if (!latest?.sessionId) return null;
  const session = await prisma.quizSession.findFirst({
    where: {
      id: latest.sessionId, userId, status: "completed", completedAt: { lt: end },
      chapterChallengeVersion: { is: { purpose: "challenge", status: "published", questions: { some: { questionId } } } }
    },
    select: { syllabusItemId: true, chapterChallengeVersion: { select: { chapterId: true } } }
  });
  if (!session || session.syllabusItemId !== session.chapterChallengeVersion?.chapterId) return null;
  const access = await getSyllabusSectionForStudent(userId, session.syllabusItemId);
  if (!access || access.locked) return null;
  // A question can belong to several banks with different purchase and preview rules.
  // Only replay stand-alone, unmodified and still-published challenge questions.
  const question = await prisma.question.findFirst({
    where: {
      id: questionId, status: "published", type: { in: ["single_choice", "multiple_choice", "true_false"] },
      sourceType: { not: "real_exam" }, sourceYear: null, paperQuestions: { none: {} },
      updatedAt: { lte: latest.createdAt }
    },
    select: { type: true, source: true, stem: true, options: true, answer: true, showAnalysis: true, analysis: true }
  });
  if (!question || !isQuestionBankAutoGradedForOwner(question.type, access.group.key, access.group.name) ||
      isRealQuestionBankTitle(question.source) || question.source.includes("真题")) return null;
  const stem = plain(question.stem, 90);
  if (!stem || !Array.isArray(question.options) || question.options.length < 2 || question.options.length > 4) return null;
  const answers = new Set((Array.isArray(question.answer) ? question.answer : [question.answer]).map(v => plain(v, 4)));
  if (answers.size === 0 || (question.type !== "multiple_choice" && answers.size !== 1)) return null;
  const options: ReviewDetail["options"] = [];
  for (const option of question.options) {
    if (!option || typeof option !== "object" || !("key" in option) || !("text" in option)) return null;
    const key = plain(option.key, 4), text = plain(option.text, 24);
    if (!key || !text || options.some(o => o.key === key)) return null;
    options.push({ key, text, correct: answers.has(key) });
  }
  if (options.filter(o => o.correct).length !== answers.size) return null;
  return {
    stem, options, analysis: question.showAnalysis ? plain(question.analysis, 420) : "",
    link: `/learn/${encodeURIComponent(session.syllabusItemId)}/result?sessionId=${encodeURIComponent(latest.sessionId)}&details=1`
  };
}
