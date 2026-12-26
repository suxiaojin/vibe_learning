import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarDays, ChevronRight, Eye } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasWeeklyDraft, normalizeWeeklyConfig, readWeeklyDraft, weeklyAdminPath } from "@/lib/weekly-config";
import { monday, shiftWeek, weekKey, weekLabel } from "@/lib/weekly-dates";
import { beijingMinute, publicationStatus } from "./publication";

export default async function WeeklyAdmin({ searchParams }: { searchParams: Promise<{ page?: string; date?: string }> }) {
  await requireAdmin();
  const { page: pageQuery, date } = await searchParams;
  if (date) {
    const day = new Date(`${date}T00:00:00Z`);
    if (!Number.isFinite(+day) || weekKey(day) !== date) notFound();
    redirect(`${weeklyAdminPath}/${weekKey(monday(day))}`);
  }
  const now = new Date();
  const current = monday(now);
  const page = pageQuery && /^[1-9]\d{0,5}$/.test(pageQuery) ? Number(pageQuery) : 1;
  const pageSize = 12;
  const [total, issues] = await prisma.$transaction([
    prisma.weeklyReportIssue.count(),
    prisma.weeklyReportIssue.findMany({
      orderBy: { weekStart: "desc" }, skip: (page - 1) * pageSize, take: pageSize,
      select: { weekStart: true, config: true, publishedAt: true, _count: { select: { reports: true } } }
    })
  ], { isolationLevel: "RepeatableRead" });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (page > pages) notFound();

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-black text-ink">学习周报管理</h1>
        <form action={weeklyAdminPath} className="flex flex-wrap items-end gap-2">
          <label><span className="label">选择统计周内任意一天</span>
            <input className="input rounded-none" type="date" name="date" required defaultValue={weekKey(current)} />
          </label>
          <button type="submit" className="primary-button rounded-none"><CalendarDays size={16} />配置该周</button>
        </form>
      </header>

      <section className="border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-3 lg:grid-cols-3">
          {["上周", "本周", "下周"].map((label, index) => {
            const start = shiftWeek(current, index - 1);
            return (
              <Link key={label} href={`${weeklyAdminPath}/${weekKey(start)}`}
                className="flex items-center justify-between gap-2 border border-slate-200 p-4 hover:border-teal hover:text-teal">
                <div><p className="font-bold">{label}</p><p className="mt-1 text-sm tabular-nums text-slate-600">{weekLabel(start)}</p></div>
                <ChevronRight className="shrink-0 text-teal" size={18} />
              </Link>
            );
          })}
        </div>
        <p className="mt-4 border-l-4 border-amber-400 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">
          每周一北京时间 00:00 起，上周未配置的周报按默认主题自动开放。
          <strong>只存草稿会暂停该周自动发布。</strong>请在预览后选择立即发布或定时发布。
        </p>
      </section>

      <section className="border border-slate-200 bg-white shadow-sm">
        <h2 className="p-4 font-bold text-ink">周报期次 <span className="ml-1 text-sm font-normal text-slate-500">共 {total} 期</span></h2>
        {issues.length ? <div className="overflow-x-auto">
          <table className="w-full min-w-[790px] text-left text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr>
              {["统计周", "主题", "状态", "发布时间（北京）", "已生成", "操作"].map(name => <th className="p-3" scope="col" key={name}>{name}</th>)}
            </tr></thead>
            <tbody>
              {issues.map(issue => {
                const key = weekKey(issue.weekStart);
                const status = publicationStatus(issue.publishedAt, now);
                const draft = Boolean(issue.publishedAt) && hasWeeklyDraft(issue.config);
                return (
                  <tr key={key} className="border-t border-slate-100">
                    <td className="whitespace-nowrap p-3 font-semibold tabular-nums"><Link className="hover:text-teal" href={`${weeklyAdminPath}/${key}`}>{weekLabel(issue.weekStart)}</Link></td>
                    <td className="p-3">{(issue.publishedAt ? normalizeWeeklyConfig(issue.config) : readWeeklyDraft(issue.config)).title}</td>
                    <td className="p-3"><span className={`badge ${status.style}`}>{status.text}</span>
                      {draft ? <p className="mt-1 text-xs text-amber-700">有未发布修改</p> : null}
                    </td>
                    <td className="whitespace-nowrap p-3 tabular-nums">{issue.publishedAt ? beijingMinute(issue.publishedAt).replace("T", " ") : "—"}</td>
                    <td className="p-3 tabular-nums">{issue._count.reports} 份</td>
                    <td className="p-3">
                      <div className="flex items-center gap-4 whitespace-nowrap font-semibold text-teal">
                        <Link className="hover:underline" href={`${weeklyAdminPath}/${key}`}>管理</Link>
                        <a className="inline-flex items-center gap-1 hover:underline" href={`${weeklyAdminPath}/preview/${key}`} target="_blank" rel="noopener noreferrer"><Eye size={14} />{draft ? "预览草稿" : "预览"}</a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div> : <p className="px-4 pb-6 text-sm text-slate-600">还没有已保存的期次。选择上方统计周，配置本期主题。</p>}
      </section>
      {pages > 1 ? <nav className="flex items-center justify-center gap-4 text-sm" aria-label="周报分页">
        {page > 1 ? <Link className="secondary-button" href={`${weeklyAdminPath}?page=${page - 1}`}>上一页</Link> : null}
        <span>第 {page} / {pages} 页</span>
        {page < pages ? <Link className="secondary-button" href={`${weeklyAdminPath}?page=${page + 1}`}>下一页</Link> : null}
      </nav> : null}
    </div>
  );
}
