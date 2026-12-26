import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readWeeklyDraft } from "@/lib/weekly-config";
import { parseWeek, weekOpen } from "@/lib/weekly-dates";
import { weeklyDocument } from "@/lib/weekly-document";
import { weeklyView } from "@/lib/weekly-view";

export const dynamic = "force-dynamic";

// Design previews are synthetic and never access a student's record.
export async function GET(_request: Request, { params }: { params: Promise<{ week: string }> }) {
  await requireAdmin();
  const start = parseWeek((await params).week);
  if (!start) notFound();
  const issue = await prisma.weeklyReportIssue.findUnique({ where: { weekStart: start } });
  const date = (day: number) => new Date(+weekOpen(start) + (day * 24 + 21.6) * 3600000).toISOString();
  const minutes = [0,92,45,56,83,135,105];
  return weeklyDocument(weeklyView(start, readWeeklyDraft(issue?.config), {
    version: 1, nickname: "小苏", number: 12, age: 81,
    current: { attempts:326, accuracy:82.4, passed:18, papers:3, special:86, ai:26, uniqueQuestions:256 },
    previous: { attempts:248, accuracy:77.2, passed:12, papers:2, special:63, ai:18, uniqueQuestions:202 },
    dailyAttempts: [0,58,23,39,52,86,68], activeDays: minutes.map(Boolean),
    seconds: minutes.map(m=>m*60), previousSeconds: 433*60, totalAttempts: 1098,
    milestone: { count:1000, at:date(5) },
    review: { retried:38, corrected:32, sample: {
      questionId:"preview", title:"计算机网络 · 数据传输速率",
      history:[-6,-4,2,5].map(day=>({at:date(day),correct:day>0}))
    } },
    peers: { regionName:"江苏专转本", active:1286, sameTopic:237, samePaper:18, following:5 }
  }, {
    stem:"一条带宽为 100 Mbps 的网络，理论上每秒最多可传输多少 MB 的数据？",
    options:["10 MB","12.5 MB","100 MB","800 MB"].map((text,i)=>({key:"ABCD"[i],text,correct:i===1})),
    analysis:"1 字节包含 8 个比特，理论速率为 100 ÷ 8 = 12.5 MB/s。", link:""
  }, true));
}
