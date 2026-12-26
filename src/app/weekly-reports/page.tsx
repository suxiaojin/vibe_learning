import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDownRight, ArrowLeft, CalendarDays } from "lucide-react";
import { StudentPageShell } from "@/components/student-page-shell";
import { getStudentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeWeeklyConfig } from "@/lib/weekly-config";
import { issueNumber, monday, shiftWeek, weekKey, weekLabel, weekOpen, weekRelease } from "@/lib/weekly-dates";

export const metadata = { title: "我的学习周报", robots: { index: false, follow: false } };

export default async function WeeklyArchive({ searchParams }: { searchParams: Promise<{page?: string}> }) {
  const user = await getStudentSession();
  if (!user) redirect("/login");
  const now = new Date();
  const latest = shiftWeek(monday(now), -1);
  const count = Math.max(0, issueNumber(latest, user.createdAt));
  const size = 8;
  const pages = Math.max(1, Math.ceil(count / size));
  const page = Math.max(1, Math.min(pages, Math.floor(Number((await searchParams).page) || 1)));
  const dates = Array.from({ length: Math.min(size, count - (page - 1) * size) }, (_,i) => shiftWeek(latest, -((page - 1) * size + i)));
  const [rows, activity] = await Promise.all([prisma.weeklyReportIssue.findMany({
    where: { weekStart: { in: dates } }, select: { weekStart:true, config:true, publishedAt:true }
  }), dates.length ? prisma.$queryRaw<{week:string; total:number}[]>`
    SELECT to_char(date_trunc('week', "createdAt" + interval '8 hours'), 'YYYY-MM-DD') AS week,
      count(*)::int AS total FROM "question_attempts"
    WHERE "userId" = ${user.id} AND "createdAt" >= ${weekOpen(dates[dates.length - 1])}
      AND "createdAt" < ${weekRelease(dates[0])}
    GROUP BY 1
  ` : []]);
  const entries = dates.flatMap(start => {
    const row = rows.find(r => +r.weekStart === +start);
    if (row && (!row.publishedAt || row.publishedAt > now)) return [];
    return [{ start, theme:normalizeWeeklyConfig(row?.config) }];
  });
  return (
    <StudentPageShell active="me" maxWidthClassName="max-w-5xl">
      <Link href="/me" className="inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16}/>返回我的主页</Link>
      <header className="my-7"><h1 className="text-3xl font-bold">我的学习周报</h1>
        <p className="mt-2 text-sm text-slate-600">按北京时间周一至周日记录。每周一在这里回顾过去七天。</p>
      </header>
      {entries.length ? <div className="grid gap-5 md:grid-cols-2">
        {entries.map(({ start, theme })=>(
          <a key={weekKey(start)} href={"/weekly-reports/"+weekKey(start)} className="group relative isolate flex aspect-[1.92] flex-col justify-between overflow-hidden rounded-2xl bg-sky-800 p-6 text-white shadow-sm sm:p-8">
            <img className="absolute inset-0 -z-20 size-full object-cover transition-transform duration-700 group-hover:scale-105" src={theme.morning} alt="" />
            <span className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950/65 via-slate-950/25 to-transparent" />
            <span className="flex items-center justify-between text-xs font-semibold tracking-widest">
              VOL. {String(issueNumber(start, user.createdAt)).padStart(3,"0")}
              {activity.some(a => a.week === weekKey(start)) && <span className="rounded-full bg-sky-950/60 px-3 py-1 tracking-normal">
                答题 {activity.find(a=>a.week === weekKey(start))?.total} 次
              </span>}
            </span>
            <h2 className="font-serif text-2xl font-bold tracking-wider sm:text-3xl">{theme.title}</h2>
            <span className="flex items-center justify-between gap-3 text-sm font-medium"><span className="flex items-center gap-2"><CalendarDays size={16}/>{weekLabel(start)}</span><ArrowDownRight size={22}/></span>
          </a>
        ))}
      </div> : <div className="rounded-2xl bg-white px-6 py-14 text-center text-slate-600">{count ? "这个时间段还没有开放的周报。" : "第一周正在记录中，下周一再来看看吧。"}</div>}
      {pages > 1 && <nav aria-label="历史周报" className="mt-6 flex items-center justify-center gap-5 text-sm">
        {page > 1 && <Link className="secondary-button" href={"?page="+(page-1)}>较新周报</Link>}
        <span>{page} / {pages}</span>
        {page < pages && <Link className="secondary-button" href={"?page="+(page+1)}>更早周报</Link>}
      </nav>}
    </StudentPageShell>
  );
}
