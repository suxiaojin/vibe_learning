import assert from "node:assert/strict";
import { test } from "node:test";
import { prisma } from "../src/lib/prisma";
import { getWeeklyReportData } from "../src/lib/weekly-report-data";
import { getReviewDetail } from "../src/lib/weekly-review";
import {
  activityByDay,
  summarizeWeek,
  weeklyMilestone,
  weeklyReportRange,
  weeklyRetries,
  type ReportAttempt
} from "../src/lib/weekly-report-metrics";

const monday = new Date("2026-12-28T00:00:00Z");
const { start, previousStart, end } = weeklyReportRange(monday);
function attempt(questionId: string, offset: number, correct: boolean | null, id = "qa"): ReportAttempt {
  return {
    questionId, id: id + "_" + questionId, createdAt: new Date(+start + offset),
    isCorrect: !!correct, gradingStatus: correct === null ? "ungraded" : "auto_graded"
  };
}

test("Shanghai week boundaries across New Year are half-open and independent of the runtime timezone", () => {
  assert.equal(previousStart.toISOString(), "2026-12-20T16:00:00.000Z");
  assert.equal(start.toISOString(), "2026-12-27T16:00:00.000Z");
  assert.equal(end.toISOString(), "2027-01-03T16:00:00.000Z");
  assert.throws(() => weeklyReportRange(start), RangeError);
  assert.throws(() => weeklyReportRange(new Date("2026-12-29")), RangeError);
  const rows = [-1, 0, 1, 7 * 86400000 - 1, 7 * 86400000].map(t => attempt("a", t, true));
  assert.deepEqual(activityByDay(start, rows, [null, previousStart, end, new Date(+start + 86400000)]), {
    dailyAttempts: [2, 0, 0, 0, 0, 0, 1],
    activeDays: [true, true, false, false, false, false, true]
  });
});

test("answer counts retain subjective questions, but only first graded outcomes determine accuracy", () => {
  const week = summarizeWeek([
    attempt("1", 1, null), attempt("1", 2, false), attempt("1", 3, true),
    attempt("2", 4, true), attempt("2", 5, false), attempt("3", 6, true), attempt("4", 7, null)
  ], [], 2);
  assert.deepEqual(week, { attempts: 7, uniqueQuestions: 4, accuracy: 66.7, passed: 0, papers: 0, special: 0, ai: 2 });
  assert.equal(summarizeWeek([], [], 0).accuracy, null);
  assert.equal(summarizeWeek([attempt("1", 0, null)], [], 0).accuracy, null);
  assert.equal(summarizeWeek([attempt("1", 0, false)], [], 0).accuracy, 0);
});

test("count submitted exam runs, special attempts and distinct passed levels including unscored sessions", () => {
  const week = summarizeWeek([
    attempt("a_b", 0, true, "pe_user_run1"), attempt("b", 0, true, "pe_user_run1"),
    attempt("b", 1, true, "pe_user_run2"), attempt("b", 2, null, "english_pe_user_paper_run1"),
    attempt("q", 3, false, "sp_user_run1"), attempt("q", 4, true, "sp_user_run2")
  ], [
    { syllabusItemId: "a", score: 80, completedAt: start }, { syllabusItemId: "a", score: 90, completedAt: start },
    { syllabusItemId: "b", score: 79, completedAt: start }, { syllabusItemId: "c", score: null, completedAt: start }
  ], 0);
  assert.equal(week.papers, 3);
  assert.equal(week.special, 2);
  assert.equal(week.passed, 2);
});

test("retries require a preceding graded error; use each question's final graded outcome", () => {
  const prior = new Map([["old", previousStart], ["noGrade", previousStart]]);
  const week = weeklyRetries([
    attempt("old", 0, true), attempt("old", 1, false), attempt("onlyWrong", 2, false),
    attempt("noGrade", 3, null), attempt("new", 4, false), attempt("new", 5, true),
    attempt("new", 6, null), attempt("sameTime", 7, false), attempt("sameTime", 7, true)
  ], prior);
  assert.equal(week.retried, 2);
  assert.equal(week.corrected, 1);
  assert.equal(week.sample?.last.questionId, "new");
  assert.equal(week.sample?.mistake.getTime(), +start + 4);
  assert.equal(weeklyRetries([], prior).sample, undefined);
  assert.equal(weeklyRetries([attempt("old", 0, false)], prior).corrected, 0);
});

test("only newly crossed milestones appear and carry their actual event time", () => {
  const rows = [attempt("q", 0, true), attempt("r", 100, true)];
  assert.equal(weeklyMilestone(0, rows)?.count, 1);
  assert.equal(weeklyMilestone(98, rows)?.count, 100);
  assert.deepEqual(weeklyMilestone(998, rows), { count: 1000, at: rows[1].createdAt.toISOString() });
  assert.equal(weeklyMilestone(1000, rows), null);
  assert.equal(weeklyMilestone(0, []), null);
});

test("the report queries use scoped read-only data and review rechecks the current course and paper restrictions", async () => {
  const rows = [attempt("q", -1, false), attempt("q", 1, true)];
  let hasProfile = true, showAnalysis = false, sessionId: string | null = "session";
  let stem = "<p>以下哪项正确？</p>";
  // No fallback to a database. Fail on any unrecognized query, especially writes.
  prisma.$use(async ({ model, action, args }) => {
    const where = args.where;
    switch (model + "." + action) {
      case "QuestionAttempt.findMany":
        assert.equal(where.userId, "student");
        assert.equal(where.createdAt.lt.getTime(), +end);
        assert(!args.select.selectedAnswer);
        return where.questionId ? rows.slice().reverse() : rows;
      case "QuestionAttempt.count":
        assert.equal(where.userId, "student");
        assert.equal(where.createdAt.lt.getTime(), +start);
        return 1;
      case "QuestionAttempt.groupBy":
        assert.equal(where.gradingStatus, "auto_graded");
        assert.equal(where.isCorrect, false);
        assert.equal(where.userId, "student");
        return [{ questionId: "q", _max: { createdAt: rows[0].createdAt } }];
      case "Question.findUnique":
        assert(!args.select.stem && !args.select.answer && !args.select.analysis);
        return { status: "published", type: "single_choice" };
      case "User.count":
        assert.equal(where.id.not, "student");
        assert.equal(where.role, "student");
        assert.equal(where.status, "active");
        assert.equal(where.blockedBy.none.blockerId, "student");
        assert.equal(where.blockedUsers.none.blockedId, "student");
        assert.equal(where.studentProfile.is.allowBuddySearch, true);
        assert.equal(where.studentProfile.is.regionId, "region");
        return 0;
      case "QuizSession.findMany":
      case "AiConversation.findMany":
      case "AiStudyChatMessage.findMany":
      case "AiStudyProgress.findMany":
      case "OfficialStudyMaterialReadProgress.findMany":
      case "UserSyllabusProgress.findMany":
        assert.equal(where.userId, "student");
        return [];
      case "StudentProfile.findUnique":
        return hasProfile ? { regionId: "region", majorId: "m", publicSubjectId: "p", region: { id: "region", name: "江苏" } } : null;
      case "LearningCourse.findMany":
        return [{
          id: "course", name: "计算机", courseType: "major", major: { name: "计算机" },
          syllabusItems: [{ id: "section", courseId: "course", title: "网络", parentId: null, checkpointScope: null }]
        }];
      case "ChapterChallengeVersion.findMany":
        return [{ id: "v", chapterId: "section", questions: [{ questionId: "q" }] }];
      case "QuestionAttempt.findFirst":
        assert.equal(where.userId, "student");
        assert.equal(where.questionId, "q");
        assert.equal(where.createdAt.lt.getTime(), +end);
        return { sessionId, createdAt: rows[1].createdAt };
      case "QuizSession.findFirst":
        assert.equal(where.userId, "student");
        assert.equal(where.status, "completed");
        assert.equal(where.completedAt.lt.getTime(), +end);
        assert.equal(where.chapterChallengeVersion.is.purpose, "challenge");
        assert.equal(where.chapterChallengeVersion.is.questions.some.questionId, "q");
        return { syllabusItemId: "section", chapterChallengeVersion: { chapterId: "section" } };
      case "Question.findFirst":
        assert.equal(where.status, "published");
        assert.equal(where.sourceType.not, "real_exam");
        assert.deepEqual(where.paperQuestions, { none: {} });
        assert.equal(+where.updatedAt.lte, +rows[1].createdAt);
        return {
          type: "single_choice", source: "人工录入", stem, answer: ["A"], showAnalysis, analysis: "<b>正确解释</b>",
          options: [{ key: "A", text: "<p>选项一</p>" }, { key: "B", text: "选项二" }]
        };
      default: throw new Error("Unexpected query: " + model + "." + action);
    }
  });
  const report = await getWeeklyReportData("student", monday);
  assert.equal(report.previous.accuracy, 0);
  assert.equal(report.current.accuracy, 100);
  assert.equal(report.totalAttempts, 2);
  assert.equal(report.review.corrected, 1);
  assert.equal(report.review.sample?.title, "单选题");
  assert.deepEqual(report.review.sample?.history.map(h => h.correct), [false, true]);
  const read = () => getReviewDetail("student", "q", end);
  const detail = await read();
  assert.equal(detail?.stem, "以下哪项正确？");
  assert.equal(detail?.options[0].text, "选项一");
  assert.equal(detail?.options[0].correct, true);
  assert.equal(detail?.analysis, "");
  assert.equal(detail?.link, "/learn/section/result?sessionId=session&details=1");
  showAnalysis = true;
  assert.equal((await read())?.analysis, "正确解释");
  stem = '<img src="diagram.png">图中标记代表什么？';
  assert.equal(await read(), null);
  stem = "普通题目";
  hasProfile = false;
  assert.equal(await read(), null);
  hasProfile = true;
  sessionId = null;
  assert.equal(await read(), null);
});
