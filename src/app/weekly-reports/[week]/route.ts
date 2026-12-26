import { notFound, redirect } from "next/navigation";
import { getStudentSession } from "@/lib/auth";
import { normalizeWeeklyConfig } from "@/lib/weekly-config";
import { parseWeek, weekRelease } from "@/lib/weekly-dates";
import { weeklyDocument } from "@/lib/weekly-document";
import { getSnapshot, visibleIssue } from "@/lib/weekly-reports";
import { getReviewDetail } from "@/lib/weekly-review";
import { weeklyView } from "@/lib/weekly-view";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ week: string }> }) {
  const user = await getStudentSession();
  if (!user) redirect("/login");
  const start = parseWeek((await params).week);
  if (!start) notFound();
  const issue = await visibleIssue(user, start);
  if (!issue) notFound();
  const snapshot = await getSnapshot(user, issue);
  const detail = snapshot.review.sample
    ? await getReviewDetail(user.id, snapshot.review.sample.questionId, weekRelease(start))
    : null;
  return weeklyDocument(weeklyView(start, normalizeWeeklyConfig(issue.config), snapshot, detail));
}
