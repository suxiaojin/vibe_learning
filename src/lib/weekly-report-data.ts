import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { questionBankTypeDefaultLabels } from "@/lib/question-bank-types";
import {
  activityByDay,
  paperRun,
  summarizeWeek,
  weeklyMilestone,
  weeklyReportRange,
  weeklyRetries,
  type ReportAttempt,
  type WeeklyMetrics
} from "./weekly-report-metrics";

export type { WeeklyMetrics } from "./weekly-report-metrics";

type ReviewSample = {
  questionId: string;
  title: string;
  history: { at: string; correct: boolean }[];
};

export type WeeklyReportData = {
  current: WeeklyMetrics;
  previous: WeeklyMetrics;
  dailyAttempts: number[];
  activeDays: boolean[];
  totalAttempts: number;
  milestone: { count: number; at: string } | null;
  review: { retried: number; corrected: number; sample: ReviewSample | null };
  peers: { regionName: string | null; active: number; sameTopic: number; samePaper: number; following: number };
};

// Only finalized answer rows. Pending requests, failed reservations and cached page visits are not answers.
const answerPurposes = [
  "past_exam_ai_doubt", "past_exam_ai_follow_up",
  "special_practice_ai_doubt", "special_practice_ai_follow_up",
  "wrong_question_ai_explanation", "wrong_question_ai_follow_up"
];
type DateRange = { gte: Date; lt: Date };

async function getReview(userId: string, createdAt: DateRange, current: ReportAttempt[]): Promise<WeeklyReportData["review"]> {
  const questionIds = [...new Set(current.filter(a => a.gradingStatus === "auto_graded").map(a => a.questionId))];
  if (!questionIds.length) return { retried: 0, corrected: 0, sample: null };
  const prior = await prisma.questionAttempt.groupBy({
    by: ["questionId"],
    where: { userId, questionId: { in: questionIds }, gradingStatus: "auto_graded", isCorrect: false, createdAt: { lt: createdAt.gte } },
    _max: { createdAt: true }
  });
  const mistakes = new Map<string, Date>();
  for (const row of prior) if (row._max.createdAt) mistakes.set(row.questionId, row._max.createdAt);
  const { retried, corrected, sample } = weeklyRetries(current, mistakes);
  if (!sample) return { retried, corrected, sample: null };

  // Never persist stems, options, solutions, analysis, or a student's submitted answer in a report.
  const questionId = sample.last.questionId;
  const [question, recent] = await Promise.all([
    prisma.question.findUnique({
      where: { id: questionId },
      select: {
        type: true, status: true,
        knowledgePoint: { select: { title: true, status: true, chapter: { select: { status: true } } } },
        syllabusItem: { select: { title: true, status: true, course: { select: { status: true } } } }
      }
    }),
    prisma.questionAttempt.findMany({
      where: { userId, questionId, gradingStatus: "auto_graded", createdAt: { lt: createdAt.lt } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { createdAt: true, isCorrect: true }, take: 4
    })
  ]);
  if (!question || !recent.length) return { retried, corrected, sample: null };
  const point = question.knowledgePoint, section = question.syllabusItem;
  const topic = question.status !== "published" ? "" :
    point?.status === "published" && point.chapter.status === "published" ? point.title :
      section?.status === "published" && section.course.status === "published" ? section.title : "";
  const label = questionBankTypeDefaultLabels[question.type] + "题";
  const title = topic ? [...topic].slice(0, 28).join("") + " · " + label : label;
  const history = recent.reverse().map(row => ({ at: row.createdAt.toISOString(), correct: row.isCorrect }));
  // Keep the original mistake visible even after four or more consecutive successes.
  if (!history.some((entry, i) => !entry.correct && i < history.length - 1)) {
    history.splice(0, Math.max(0, history.length - 3), { at: sample.mistake.toISOString(), correct: false });
  }
  return { retried, corrected, sample: { questionId, title, history } };
}

async function getPeers(userId: string, createdAt: DateRange, current: ReportAttempt[]): Promise<WeeklyReportData["peers"]> {
  const profile = await prisma.studentProfile.findUnique({
    where: { userId }, select: { region: { select: { id: true, name: true } } }
  });
  const region = profile?.region;
  const cohort: Prisma.UserWhereInput = {
    id: { not: userId }, role: "student", status: "active",
    blockedBy: { none: { blockerId: userId } }, blockedUsers: { none: { blockedId: userId } },
    studentProfile: { is: { allowBuddySearch: true, regionId: region?.id } }
  };
  // Count users, not answers. No other user's ID, profile or answer history leaves the DB.
  const count = (where: Prisma.QuestionAttemptWhereInput, followed = false) => prisma.user.count({
    where: {
      ...cohort,
      attempts: { some: { createdAt, ...where } },
      followers: followed ? { some: { followerId: userId, createdAt: { lt: createdAt.lt } } } : undefined
    }
  });
  const [active, following] = await Promise.all([count({}), count({}, true)]);
  const base = { regionName: region?.name ?? null, active, following, sameTopic: 0, samePaper: 0 };
  if (!active || !current.length) return base;

  const topics = new Set<string>(), points = new Set<string>(), papers = new Set<string>();
  const submitted = new Set(current.filter(paperRun).map(a => a.questionId));
  const questions = await prisma.question.findMany({
    where: { status: "published", id: { in: [...new Set(current.map(a => a.questionId))] } },
    select: {
      id: true, syllabusItemId: true, knowledgePointId: true,
      knowledgeTags: { select: { syllabusItemId: true } },
      paperQuestions: { select: { paperId: true } }
    }
  });
  for (const q of questions) {
    if (q.syllabusItemId) topics.add(q.syllabusItemId);
    if (q.knowledgePointId) points.add(q.knowledgePointId);
    q.knowledgeTags.forEach(tag => topics.add(tag.syllabusItemId));
    // General past-exam attempts omit the paper ID. Skip ambiguous question-to-paper mappings.
    if (submitted.has(q.id) && q.paperQuestions.length === 1) papers.add(q.paperQuestions[0].paperId);
  }
  const matchingTopics: Prisma.QuestionWhereInput[] = [];
  if (points.size) matchingTopics.push({ knowledgePointId: { in: [...points] } });
  if (topics.size) matchingTopics.push(
    { syllabusItemId: { in: [...topics] } },
    { knowledgeTags: { some: { syllabusItemId: { in: [...topics] } } } }
  );
  const [sameTopic, samePaper] = await Promise.all([
    matchingTopics.length ? count({ question: { status: "published", OR: matchingTopics } }) : 0,
    papers.size ? count({
      OR: [{ id: { startsWith: "pe_" } }, { id: { startsWith: "english_pe_" } }],
      question: { status: "published", paperQuestions: {
        some: { paperId: { in: [...papers] } }, every: { paperId: { in: [...papers] } }
      } }
    }) : 0
  ]);
  return { ...base, sameTopic, samePaper };
}

/** Call only with the authenticated student's ID, or from the trusted report generator.
 * weekStart is a UTC date label for Monday in Shanghai. All time windows are half-open. */
export async function getWeeklyReportData(userId: string, weekStart: Date): Promise<WeeklyReportData> {
  const { previousStart, start, end } = weeklyReportRange(weekStart);
  const range = { gte: start, lt: end };
  const both = { gte: previousStart, lt: end };
  const [attempts, before, sessions, conversations, chat, materials, progress] = await Promise.all([
    prisma.questionAttempt.findMany({
      where: { userId, createdAt: both },
      select: { id: true, createdAt: true, questionId: true, gradingStatus: true, isCorrect: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }]
    }),
    prisma.questionAttempt.count({ where: { userId, createdAt: { lt: start } } }),
    prisma.quizSession.findMany({
      where: { userId, status: "completed", completedAt: both },
      select: { completedAt: true, score: true, syllabusItemId: true }
    }),
    prisma.aiConversation.findMany({
      where: { userId, createdAt: both, purpose: { in: answerPurposes } }, select: { createdAt: true }
    }),
    prisma.aiStudyChatMessage.findMany({
      where: { userId, role: "assistant", createdAt: both }, select: { createdAt: true }
    }),
    // These records retain only last activity. They provide evidence for one day,
    // never a reliable historical count of distinct materials, pages or minutes.
    prisma.officialStudyMaterialReadProgress.findMany({
      where: { userId, updatedAt: range }, select: { updatedAt: true }
    }),
    prisma.aiStudyProgress.findMany({
      where: { userId, lastStudiedAt: range }, select: { lastStudiedAt: true }
    })
  ]);
  const current = attempts.filter(a => a.createdAt >= start);
  const answers = [...conversations, ...chat];
  const thisWeekAI = answers.filter(a => a.createdAt >= start).length;
  const [review, peers] = await Promise.all([
    getReview(userId, range, current), getPeers(userId, range, current)
  ]);
  return {
    current: summarizeWeek(current, sessions.filter(s => s.completedAt && s.completedAt >= start), thisWeekAI),
    previous: summarizeWeek(attempts.filter(a => a.createdAt < start), sessions.filter(s => s.completedAt && s.completedAt < start), answers.length - thisWeekAI),
    ...activityByDay(start, current, [
      ...sessions.map(s => s.completedAt), ...answers.map(a => a.createdAt),
      ...materials.map(m => m.updatedAt), ...progress.map(p => p.lastStudiedAt)
    ]),
    totalAttempts: before + current.length,
    milestone: weeklyMilestone(before, current), review, peers
  };
}
