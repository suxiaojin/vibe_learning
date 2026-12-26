import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getWeeklyReportData, type WeeklyReportData } from "@/lib/weekly-report-data";
import { issueNumber, monday, reportDays, shiftWeek, weekRelease } from "@/lib/weekly-dates";

export type ReportOwner = { id: string; createdAt: Date };
export type WeeklySnapshot = WeeklyReportData & {
  version: 1;
  nickname: string;
  number: number;
  age: number;
  seconds: number[];
  previousSeconds: number;
};

// An existing draft, scheduled release or withdrawal always wins over auto-publication.
export async function ensureIssues(starts: Date[], now = new Date()) {
  const dates = starts.filter(date => weekRelease(date) <= now);
  if (!dates.length) return;
  const existing = await prisma.weeklyReportIssue.findMany({ where: { weekStart: { in: dates } }, select: { weekStart: true } });
  const missing = dates.filter(date => !existing.some(row => +row.weekStart === +date));
  if (missing.length) {
    await prisma.weeklyReportIssue.createMany({
      data: missing.map(weekStart => ({ weekStart, config: {}, publishedAt: weekRelease(weekStart) })),
      skipDuplicates: true
    });
  }
}

export async function visibleIssue(user: ReportOwner, start: Date, now = new Date()) {
  if (start < monday(user.createdAt) || weekRelease(start) > now) return null;
  await ensureIssues([start], now);
  return prisma.weeklyReportIssue.findFirst({ where: { weekStart: start, publishedAt: { lte: now } } });
}

async function makeSnapshot(user: ReportOwner, start: Date): Promise<WeeklySnapshot> {
  const [stats, profile, days] = await Promise.all([
    getWeeklyReportData(user.id, start),
    prisma.studentProfile.findUnique({ where: { userId: user.id }, select: { nickname: true } }),
    prisma.studyActivityDay.findMany({
      where: { userId: user.id, date: { gte: shiftWeek(start, -1), lt: shiftWeek(start, 1) } },
      select: { date: true, activeSeconds: true }
    })
  ]);
  const seconds = Array<number>(7).fill(0);
  let previousSeconds = 0;
  for (const day of days) {
    if (day.date < start) previousSeconds += day.activeSeconds;
    else seconds[Math.round((+day.date - +start) / 86400000)] = day.activeSeconds;
  }
  return {
    ...stats, version: 1, seconds, previousSeconds,
    nickname: profile?.nickname?.trim() || "同学",
    number: issueNumber(start, user.createdAt),
    age: reportDays(start, user.createdAt),
    activeDays: stats.activeDays.map((active, i) => active || seconds[i] > 0)
  };
}

export async function getSnapshot(user: ReportOwner, issue: { id: string; weekStart: Date }) {
  const key = { userId: user.id, issueId: issue.id };
  const existing = await prisma.weeklyReport.findUnique({ where: { issueId_userId: key } });
  if (existing) return existing.data as unknown as WeeklySnapshot;
  const snapshot = await makeSnapshot(user, issue.weekStart);
  // A concurrent visit and the worker may both reach this point. Never replace a saved week.
  await prisma.weeklyReport.createMany({
    data: [{ ...key, data: snapshot as unknown as Prisma.InputJsonValue }], skipDuplicates: true
  });
  const row = await prisma.weeklyReport.findUniqueOrThrow({ where: { issueId_userId: key } });
  return row.data as unknown as WeeklySnapshot;
}

// Bounded batches keep the notification worker available. Older weeks can always
// be materialised on demand, even if the worker was down at publication time.
export async function generateWeeklyBatch(now = new Date()) {
  const weekStart = shiftWeek(monday(now), -1);
  await ensureIssues([weekStart], now);
  const issue = await prisma.weeklyReportIssue.findFirst({ where: { weekStart, publishedAt: { lte: now } } });
  if (!issue) return 0;
  const users = await prisma.user.findMany({
    where: { role: "student", status: "active", createdAt: { lt: weekRelease(weekStart) },
      weeklyReports: { none: { issueId: issue.id } } },
    orderBy: { id: "asc" }, select: { id: true, createdAt: true }, take: 20
  });
  let completed = 0;
  for (const user of users) {
    try { await getSnapshot(user, issue); completed++; }
    catch { console.error("Weekly report generation failed for one account"); }
  }
  return completed;
}
