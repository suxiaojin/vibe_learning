import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Eye } from "lucide-react";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasWeeklyDraft, readWeeklyDraft, weeklyAdminPath } from "@/lib/weekly-config";
import { parseWeek, weekLabel, weekRelease } from "@/lib/weekly-dates";
import { withdrawWeeklyIssue } from "../actions";
import { beijingMinute, publicationStatus } from "../publication";
import { WeeklyEditor } from "./editor";

export default async function WeeklyIssuePage({ params, searchParams }: {
  params: Promise<{ week: string }>;
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  await requireAdmin();
  const { week } = await params;
  const start = parseWeek(week);
  if (!start) notFound();
  const { notice, error } = await searchParams;
  const issue = await prisma.weeklyReportIssue.findUnique({
    where: { weekStart: start }, include: { _count: { select: { reports: true } } }
  });
  const now = new Date();
  const release = weekRelease(start);
  const publishedAt = issue?.publishedAt ?? null;
  const published = !!publishedAt && publishedAt <= now;
  const pendingDraft = !!publishedAt && hasWeeklyDraft(issue?.config);
  const status = publicationStatus(publishedAt, now);
  const version = issue?.updatedAt.toISOString() ?? null;
  const earliest = beijingMinute(new Date(Math.max(+release, +now + 60000)));
  const scheduled = publishedAt && !published ? beijingMinute(publishedAt) : earliest;
  const message = notice === "draft" ? "草稿已保存。" : notice === "publish" ? "已发布本期周报。"
    : notice === "schedule" ? "定时发布已保存。" : notice === "withdrawn" ? "已停止发布。草稿和个人学习记录已保留。" : "";

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-teal" href={weeklyAdminPath}>
        <ArrowLeft size={16} />学习周报管理
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-black tabular-nums text-ink">{weekLabel(start)}</h1>
            {issue ? <span className={`badge ${status.style}`}>{status.text}</span> : <span className="badge bg-sky-50 text-sky-800">默认主题</span>}
            {pendingDraft ? <span className="text-sm text-amber-700">有未发布修改</span> : null}
          </div>
          <p className="mt-2 text-sm text-slate-600">
            已生成 {issue?._count.reports ?? 0} 份 · {publishedAt ? (published ? "发布于 " : "计划发布于 ") : "最早发布于 "}
            {beijingMinute(publishedAt ?? release).replace("T", " ")}（北京时间）
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {issue ? <a href={`${weeklyAdminPath}/preview/${week}`} target="_blank" rel="noopener noreferrer" className="secondary-button rounded-none">
            <Eye size={16} />预览已保存版本
          </a> : null}
          {publishedAt && version ? (
            <form id="withdraw-week" action={withdrawWeeklyIssue.bind(null, week, version)}>
              <ConfirmSubmitButton form="withdraw-week" className="secondary-button rounded-none text-red-700"
                message="确认停止发布本期周报？学生将无法查看，原有学习记录和草稿会保留。">
                {published ? "撤下本期" : "取消定时"}
              </ConfirmSubmitButton>
            </form>
          ) : null}
        </div>
      </header>
      {message ? <p role="status" className="bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p> : null}
      {error === "conflict" ? <p role="alert" className="bg-red-50 p-3 text-sm text-red-800">本期已更新，请确认当前状态后重试。</p> : null}
      <p className="border-l-4 border-amber-400 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
        {publishedAt ? "保存草稿或预览不影响当前发布版本和定时安排。修改需再次发布才会生效，个人学习数据不变。"
          : "没有配置的周报会在次周一零时自动开放。保存为草稿后，本期将暂停自动发布，请主动发布或设置定时。"}
      </p>
      <WeeklyEditor key={version ?? week} week={week} version={version} config={readWeeklyDraft(issue?.config)}
        earliest={earliest} scheduled={scheduled} published={published} canPublish={release <= now} />
    </div>
  );
}
