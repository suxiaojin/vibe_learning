import type { QuestionAttempt, QuizSession } from "@prisma/client";
import { shiftWeek, weekOpen, weekRelease } from "./weekly-dates";

const DAY = 86_400_000;

/** The database DATE is a Monday label, not a UTC instant of study. */
export function weeklyReportRange(weekStart: Date) {
  if (weekStart.getUTCDay() !== 1 || weekStart.getTime() % DAY !== 0) {
    throw new RangeError("Expected the UTC date of a Shanghai Monday");
  }
  return {
    previousStart: weekOpen(shiftWeek(weekStart, -1)),
    start: weekOpen(weekStart),
    end: weekRelease(weekStart)
  };
}

export type ReportAttempt = Pick<QuestionAttempt, "id" | "questionId" | "createdAt" | "isCorrect" | "gradingStatus">;
type Session = Pick<QuizSession, "syllabusItemId" | "score" | "completedAt">;

export type WeeklyMetrics = {
  attempts: number;
  uniqueQuestions: number;
  accuracy: number | null;
  passed: number;
  papers: number;
  special: number;
  ai: number;
};

/** The server writes one pe_<user>_<run>_<question> or english_pe_<user>_<paper>_<run>_<question> row per submitted answer. */
export function paperRun(attempt: ReportAttempt) {
  if (!attempt.id.startsWith("pe_") && !attempt.id.startsWith("english_pe_")) return null;
  return attempt.id.slice(0, -attempt.questionId.length - 1);
}

// Each question contributes its first graded answer within the period, never an ungraded submission.
// Both periods use the same denominator rule; an empty denominator is not a 0% result.
export function summarizeWeek(attempts: ReportAttempt[], sessions: Session[], ai: number): WeeklyMetrics {
  const questions = new Set<string>();
  const graded = new Set<string>();
  const papers = new Set<string>();
  let correct = 0, special = 0;
  for (const attempt of attempts) {
    questions.add(attempt.questionId);
    if (attempt.gradingStatus === "auto_graded" && !graded.has(attempt.questionId)) {
      graded.add(attempt.questionId);
      if (attempt.isCorrect) correct++;
    }
    if (attempt.id.startsWith("sp_")) special++;
    const run = paperRun(attempt);
    if (run) papers.add(run);
  }
  // Completed, unscored sessions pass under summarizeChallengeScore. Replaying a level
  // does not add another level. Progress.passedAt is mutable on a subsequent pass.
  const passed = new Set(sessions.filter(s => s.score === null || s.score >= 80).map(s => s.syllabusItemId));
  return {
    attempts: attempts.length,
    uniqueQuestions: questions.size,
    accuracy: graded.size ? Math.round(correct * 1000 / graded.size) / 10 : null,
    passed: passed.size, papers: papers.size, special, ai
  };
}

export function activityByDay(start: Date, attempts: ReportAttempt[], events: (Date | null)[]) {
  const dailyAttempts: number[] = Array(7).fill(0);
  const activeDays: boolean[] = Array(7).fill(false);
  const day = (date: Date) => Math.floor((date.getTime() - start.getTime()) / DAY);
  for (const { createdAt } of attempts) {
    const index = day(createdAt);
    if (index >= 0 && index < 7) dailyAttempts[index]++;
  }
  for (const date of events) {
    if (!date) continue;
    const index = day(date);
    if (index >= 0 && index < 7) activeDays[index] = true;
  }
  return { dailyAttempts, activeDays: activeDays.map((active, i) => active || dailyAttempts[i] > 0) };
}

export function weeklyMilestone(before: number, attempts: ReportAttempt[]) {
  const total = before + attempts.length;
  const count = total >= 1000 ? Math.floor(total / 1000) * 1000 : total >= 500 ? 500 : total >= 100 ? 100 : 1;
  const at = attempts[count - before - 1]?.createdAt;
  return at ? { count, at: at.toISOString() } : null;
}

/** Ordered by createdAt, then id. A retry requires a strictly earlier graded mistake.
 * The last graded result decides whether the question is counted as corrected. */
export function weeklyRetries(current: ReportAttempt[], previousMistakes: Map<string, Date>) {
  const mistakes = new Map(previousMistakes);
  const retried = new Map<string, { last: ReportAttempt; mistake: Date }>();
  for (const answer of current) {
    if (answer.gradingStatus !== "auto_graded") continue;
    const mistake = mistakes.get(answer.questionId);
    if (mistake && mistake < answer.createdAt) {
      retried.set(answer.questionId, { last: answer, mistake });
    }
    if (!answer.isCorrect) mistakes.set(answer.questionId, answer.createdAt);
  }
  const rows = [...retried.values()];
  const successes = rows.filter(row => row.last.isCorrect);
  const sample = (successes.length ? successes : rows).sort((a,b) => +b.last.createdAt - +a.last.createdAt)[0];
  return { retried: retried.size, corrected: successes.length, sample };
}
