"use client";

import { Gem, Loader2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { ProjectPurchaseFeedback } from "@/components/ai-study/project-purchase-feedback";
import { usePastExamPurchase } from "./use-past-exam-purchase";
import { GuestLoginButton } from "@/components/guest-login-reminder";
import type { PastExamEntry } from "@/lib/past-exam-purchase";

export type PastExamSummary = { id: string; title: string; diamondPrice: number; purchased: boolean; questionIds: string[] };
type GuestPastExamSummary = Pick<PastExamSummary, "id" | "title" | "diamondPrice"> & { questionCount: number };
const actionClass = "inline-flex min-h-11 items-center justify-center rounded-xl bg-teal px-4 text-sm font-semibold text-white transition hover:bg-teal/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/25 disabled:opacity-60";
const titleClass = "min-w-0 truncate pr-4 text-left font-semibold text-ink hover:text-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/25";
const unavailableAction = <span className="text-sm text-slate-500">暂无试题</span>;
const columns = "grid grid-cols-[minmax(300px,1fr)_150px_260px_124px] items-center px-5";

export function GuestPastExamList({ papers }: { papers: GuestPastExamSummary[] }) {
  return <PastExamTable empty={!papers.length}>
    {papers.map((paper, index) => <PastExamRowFrame
      action={paper.questionCount ? <GuestLoginButton className={actionClass} message="登录后可开始答题">开始答题</GuestLoginButton> : unavailableAction}
      index={index} key={paper.id}
      price={<><Gem aria-hidden="true" className="text-sky-500" size={16} />{paper.diamondPrice}</>}
      questionCount={paper.questionCount}
      title={paper.questionCount ? <GuestLoginButton className={`${titleClass} w-full`} message="登录后可开始答题" wide>{paper.title}</GuestLoginButton> : <span className="truncate pr-4 font-semibold text-ink">{paper.title}</span>}
    />)}
  </PastExamTable>;
}
export const pastExamStorageKey = (userId: string, paperId: string, preview = false) =>
  `${preview ? "vibe-english-past-exam-draft" : "vibe-past-exam"}:${userId}:${paperId}`;
const tones = [
  { fill: "bg-gradient-to-r from-teal to-cyan-400", track: "bg-cyan-50" },
  { fill: "bg-gradient-to-r from-[#58cc02] to-emerald-400", track: "bg-emerald-50" },
  { fill: "bg-gradient-to-r from-amber-400 to-orange-500", track: "bg-amber-50" },
  { fill: "bg-gradient-to-r from-fuchsia-400 to-violet-500", track: "bg-violet-50" },
  { fill: "bg-gradient-to-r from-sky-400 to-blue-500", track: "bg-sky-50" }
];

export function PastExamList({ courseKey, papers, userId, entry }: { courseKey: string; papers: PastExamSummary[]; userId: string; entry?: PastExamEntry }) {
  const henanEnglish = entry === "henan_english";
  const [progress, setProgress] = useState<Record<string, { count: number; submitted: boolean }>>({});
  useEffect(() => {
    function refresh() {
      const next: Record<string, { count: number; submitted: boolean }> = {};
      for (const paper of papers) {
        try {
          const stored = JSON.parse(localStorage.getItem(pastExamStorageKey(userId, paper.id, henanEnglish)) || "null");
          if (stored?.signature === paper.questionIds.join("|")) next[paper.id] = { count: paper.questionIds.filter((id) => Array.isArray(stored.answers?.[id]) && stored.answers[id].some((v: unknown) => typeof v === "string" && v.trim())).length, submitted: Boolean(stored.results && Object.keys(stored.results).length) };
        } catch { /* Storage may be unavailable. */ }
      }
      setProgress(next);
    }
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [papers, userId, henanEnglish]);
  return <PastExamTable empty={!papers.length}>
    {papers.map((paper, index) => {
      return <PastExamRow key={`${paper.id}:${paper.diamondPrice}:${paper.purchased}`} paper={paper} courseKey={courseKey} index={index} progress={progress[paper.id]} entry={entry} />;
    })}
  </PastExamTable>;
}

function PastExamRow({ paper, courseKey, index, progress, entry }: { paper: PastExamSummary; courseKey: string; index: number; progress?: { count: number; submitted: boolean }; entry?: PastExamEntry }) {
  const purchase = usePastExamPurchase(paper, courseKey, entry);
  const hasQuestions = paper.questionIds.length > 0;
  const actionLabel = progress?.submitted ? "查看结果" : progress?.count ? "继续答题" : "开始答题";
  return <>
    <PastExamRowFrame
      action={hasQuestions ? (
        <button type="button" aria-busy={purchase.pending} disabled={purchase.pending} onClick={purchase.open} className={`${actionClass} gap-1.5 whitespace-nowrap`}>
          {purchase.pending && <Loader2 aria-hidden className="shrink-0 motion-safe:animate-spin" size={16} />}
          {purchase.pending ? "打开中…" : actionLabel}
        </button>
      ) : unavailableAction}
      index={index} count={hasQuestions ? progress?.count || 0 : undefined} questionCount={paper.questionIds.length}
      price={purchase.offer.purchased ? <span className="text-teal">已购买</span> : <><Gem aria-hidden="true" className="text-sky-500" size={16} />{purchase.offer.diamondPrice}</>}
      title={hasQuestions ? <button type="button" disabled={purchase.pending} onClick={purchase.open} className={titleClass}>{paper.title}</button> : <span className="truncate pr-4 font-semibold text-ink">{paper.title}</span>}
    />
    <ProjectPurchaseFeedback {...purchase.dialogProps} />
  </>;
}

function PastExamTable({ children, empty }: { children: ReactNode; empty: boolean }) {
  if (empty) return <div className="rounded-2xl bg-white p-10 text-center text-slate-500">当前课程暂无已发布的历年真题。</div>;
  return <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
    <div className="min-w-[875px]">
      <div className={`${columns} min-h-16 bg-slate-50/90 text-sm font-semibold text-slate-500`}>
        <div>题库名称</div><div className="text-center">钻石数</div><div className="text-center">进度</div><div className="text-right">操作</div>
      </div>
      {children}
    </div>
  </section>;
}

function PastExamRowFrame({ action, count, index, price, questionCount, title }: {
  action: ReactNode; count?: number; index: number; price: ReactNode; questionCount: number; title: ReactNode;
}) {
  const percent = count && questionCount ? Math.min(100, Math.round(count / questionCount * 100)) : 0;
  const tone = tones[index % tones.length];
  return <div className={`${columns} min-h-[68px] border-t border-slate-100 text-[15px] text-slate-600 transition hover:bg-teal/5`}>
    {title}
    <div className="flex items-center justify-center gap-1.5 font-semibold">{price}</div>
    <div className="flex min-w-0 items-center gap-3">
      <div className={`h-3 min-w-32 flex-1 overflow-hidden rounded-full ${tone.track}`}><div className={`h-full rounded-full transition-all ${tone.fill}`} style={{ width: `${percent}%` }} /></div>
      <span className="w-20 shrink-0 text-right text-xs font-semibold text-slate-500">{count === undefined ? `共 ${questionCount} 题` : `已答 ${count}/${questionCount}`}</span>
    </div>
    <div className="text-right">{action}</div>
  </div>;
}
