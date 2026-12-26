import type { ReactNode } from "react";
import { BookOpen, CheckCircle2, Flame, Gem, Star, Trophy, XCircle } from "lucide-react";
import { ChallengeDifficultyStars } from "@/components/challenge-difficulty-stars";
import { CollapsiblePostText } from "@/components/collapsible-post-text";
import { RichTextContent } from "@/components/rich-text-content";
import { normalizeBuddyShareInput, type BuddyShareCard } from "@/lib/buddy-share-cards";
import { cn } from "@/lib/utils";
import { parseWeek, weekLabel } from "@/lib/weekly-dates";
import type { WeeklyShareCard } from "@/lib/weekly-share";

const heatmapLevelClasses = [
  "border-slate-200 bg-slate-100",
  "border-emerald-100 bg-emerald-100",
  "border-emerald-200 bg-emerald-300",
  "border-emerald-500 bg-emerald-500",
  "border-emerald-700 bg-emerald-700"
];

const monthLabels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const weekdayLabels = ["", "Mon", "", "Wed", "", "Fri", ""];

export function BuddyShareCardView({ card, compact = false, full = false }: { card?: BuddyShareCard | null; compact?: boolean; full?: boolean }) {
  if (!card) {
    return null;
  }

  if (card.type === "question_card") {
    const normalizedCard = normalizeBuddyShareInput(card);
    return normalizedCard?.type === "question_card"
      ? <QuestionShareCard card={normalizedCard} compact={compact} />
      : null;
  }

  if (card.type === "quiz_result_card") {
    return <QuizResultShareCard card={card} compact={compact} />;
  }

  if (card.type === "ai_study_qa_card") {
    return <AiStudyQaShareCard card={card} compact={compact} full={full} />;
  }

  if (card.type === "weekly_report_card") {
    return <WeeklyReportShareCard card={card} compact={compact} />;
  }

  return <ActiveLearningShareCard card={card} compact={compact} />;
}

function WeeklyReportShareCard({ card, compact }: { card: WeeklyShareCard; compact: boolean }) {
  const start = parseWeek(card.week);
  if (!start) return null;
  return (
    <figure className="isolate m-0 overflow-hidden rounded-2xl border border-[#214c621c] bg-[#fffdf6] text-[#193f51] shadow-sm">
      <figcaption className={cn("relative isolate flex flex-col justify-center overflow-hidden bg-[#135889] text-white",
        compact ? "min-h-32 px-4 py-4" : "min-h-40 px-5 py-5 sm:min-h-48 sm:px-7")}>
        {/* The verified poster can be a private deployment's same-origin media endpoint. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" className="absolute inset-0 -z-20 size-full object-cover object-[64%_50%]" loading="lazy" src={card.poster} />
        <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-[#052957b8] via-[#06335a5c] to-transparent" />
        <span className="flex items-center gap-2 text-xs font-semibold tracking-widest">
          VIBE <span aria-hidden="true" className="h-px w-6 bg-[#ffdf89]" /> 学习周报
        </span>
        <span className={cn("my-2 break-all font-serif font-bold tracking-wide", compact ? "text-2xl" : "text-3xl sm:text-4xl")}>{card.title}</span>
        <time dateTime={card.week} className="text-xs font-medium tabular-nums tracking-wider">{weekLabel(start)}</time>
      </figcaption>
      {card.metrics.length > 0 && (
        <dl className="flex flex-wrap gap-y-3 px-2 py-4">
          {card.metrics.map(([label, value]) => (
            <div key={label} className="flex-1 basis-[8rem] px-2 text-center">
              <dt className="text-xs font-medium text-[#526f76]">{label}</dt>
              <dd className="mt-1 text-[15px] font-bold tabular-nums text-[#087775]">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </figure>
  );
}

function AiStudyQaShareCard({
  card,
  compact,
  full
}: {
  card: Extract<BuddyShareCard, { type: "ai_study_qa_card" }>;
  compact: boolean;
  full: boolean;
}) {
  return (
    <div className={cn("min-w-0", full ? "rounded-2xl border border-[#d9e3ee] bg-white" : "border-t border-[#edf0f4]")}>
      <div className={cn("min-w-0", full ? "px-4 py-4 sm:px-5 sm:py-5" : compact ? "pt-3" : "pt-4")}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-[#667085]">
          <BookOpen aria-hidden="true" className="shrink-0 text-[#1f9d8a]" size={16} />
          <span className="font-semibold text-[#1f9d8a]">学习搭子问答</span>
          {card.materialTitle ? <><span aria-hidden="true">·</span><span className="break-all">《{card.materialTitle}》</span></> : null}
          {card.nodeTitle ? <><span aria-hidden="true">·</span><span className="break-all">{card.nodeTitle}</span></> : null}
        </div>

        {full ? (
          <h4 className="mt-3 whitespace-pre-wrap break-words text-base font-semibold leading-7 text-ink sm:text-lg">{card.question}</h4>
        ) : (
          <div className="mt-3 [&_p]:!text-base [&_p]:!font-semibold [&_p]:!leading-7 [&_p]:!text-ink sm:[&_p]:!text-lg">
            <CollapsiblePostText collapseText="收起提问" compact content={card.question} expandText="查看完整提问" previewLines={2} />
          </div>
        )}

        <div className="mt-3 border-t border-[#edf0f4] pt-3">
          <p className="sr-only">学习搭子的回答</p>
          {full ? (
            <p className="whitespace-pre-wrap break-words text-sm leading-7 text-ink/85 sm:text-[15px]">{card.answer}</p>
          ) : (
            <CollapsiblePostText collapseText="收起回答" compact content={card.answer} expandIcon="right" expandText="查看完整回答" previewLines={2} />
          )}
        </div>
        <p className="mt-3 text-[11px] text-[#98a2b3]">内容由 AI 生成，请仔细甄别</p>
      </div>
    </div>
  );
}

function QuestionShareCard({ card, compact }: { card: Extract<BuddyShareCard, { type: "question_card" }>; compact: boolean }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className={cn("border-l-4 p-4", card.wasCorrect ? "border-[#58cc02] bg-[#58cc02]/10" : "border-coral bg-coral/10")}>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black", card.wasCorrect ? "bg-[#58cc02]/15 text-[#45a000]" : "bg-coral/15 text-coral")}>
            {card.wasCorrect ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
            {card.wasCorrect ? "已掌握" : "求助讨论"}
          </span>
        </div>
        <div
          className={cn("mt-3 font-black leading-relaxed text-ink [&_img]:my-2 [&_img]:h-auto [&_img]:max-h-56 [&_img]:max-w-full [&_img]:object-contain", compact ? "text-base" : "text-lg")}
          role="heading"
          aria-level={4}
        >
          <RichTextContent value={card.title} />
        </div>
        {card.sourceTitle ? <p className="mt-2 truncate text-xs font-semibold text-slate-500">题库：{card.sourceTitle}</p> : null}
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        <AnswerBox label="我的答案" tone={card.wasCorrect ? "success" : "danger"} value={card.selectedAnswer} />
        <AnswerBox label="正确答案" tone="teal" value={card.correctAnswer} />
      </div>
    </div>
  );
}

function QuizResultShareCard({ card, compact }: { card: Extract<BuddyShareCard, { type: "quiz_result_card" }>; compact: boolean }) {
  const hasDifficultyRating = Object.prototype.hasOwnProperty.call(card, "difficultyRating");

  return (
    <div className={cn("overflow-hidden rounded-2xl border bg-white shadow-sm", card.passed ? "border-[#58cc02]" : "border-coral")}>
      <div className={cn("p-5 text-white", card.passed ? "bg-[#58cc02]" : "bg-coral")}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-xs font-black text-white/80">{card.courseTitle} / {card.chapterTitle}</p>
            <h4 className={cn("mt-2 font-black", compact ? "text-2xl" : "text-3xl")}>{card.passed ? "闯关成功" : "闯关复盘"}</h4>
            <p className="mt-1 truncate text-sm font-semibold text-white/90">{card.sectionTitle}</p>
          </div>
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl border-2 border-white/20 bg-white/15">
            <Trophy size={30} />
          </span>
        </div>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-3">
        <Metric icon={<CheckCircle2 size={20} />} label="正确题数" value={`${card.correct}/${card.total}`} />
        {hasDifficultyRating ? (
          <Metric
            icon={<Star size={20} />}
            label="本关难度"
            value={<ChallengeDifficultyStars compact value={card.difficultyRating ?? null} />}
          />
        ) : (
          <Metric icon={<Gem size={20} />} label="获得钻石" value={`+${card.diamondRewardAmount}`} />
        )}
        <Metric icon={<Flame size={20} />} label="本关得分" value={`${card.score} 分`} />
      </div>
      {card.submittedAtLabel ? <p className="border-t border-slate-100 px-4 py-3 text-xs font-semibold text-slate-400">完成时间：{card.submittedAtLabel}</p> : null}
    </div>
  );
}

function ActiveLearningShareCard({ card, compact }: { card: Extract<BuddyShareCard, { type: "active_learning_card" }>; compact: boolean }) {
  const metrics = [
    { label: "累计答题", value: `${card.totalAttempts} 道` },
    { label: "本月答题", value: `${card.monthAttemptCount} 道` },
    { label: "峰值答题数", value: formatOptionalMetric(card.peakDailyAttemptCount, "道") },
    { label: "当前连续天数", value: formatOptionalMetric(card.currentStreakDays, "天") },
    { label: "最长连续天数", value: formatOptionalMetric(card.longestStreakDays, "天") }
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-4">
        <div>
          <p className="text-xs font-black uppercase tracking-wide text-emerald-600">Active Learning</p>
          <h4 className={cn("mt-1 font-black text-ink", compact ? "text-lg" : "text-2xl")}>我的学习活跃度</h4>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px border-b border-slate-200 bg-slate-200 sm:grid-cols-5">
        {metrics.map((item) => (
          <div key={item.label} className="min-w-0 bg-white px-2 py-3 text-center last:col-span-2 sm:px-3 sm:last:col-span-1">
            <p className="truncate text-base font-black tabular-nums text-ink" title={item.value}>{item.value}</p>
            <p className="mt-0.5 text-xs font-bold text-slate-500">{item.label}</p>
          </div>
        ))}
      </div>
      <div className="overflow-hidden px-4 pb-2 pt-4">
        <div className="sm:hidden">
          <ActiveLearningHeatmapGrid weeks={card.weeks.slice(-18)} compact />
        </div>
        <div className="hidden sm:block">
          <ActiveLearningHeatmapGrid weeks={card.weeks.slice(-40)} />
        </div>
      </div>
      <div className="flex items-center justify-end gap-1 px-4 pb-4 text-[11px] font-bold text-slate-400">
        <span>Less</span>
        {heatmapLevelClasses.map((levelClass) => (
          <span key={levelClass} className={cn("size-3 rounded-[3px] border", levelClass)} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}

function ActiveLearningHeatmapGrid({
  compact = false,
  weeks
}: {
  compact?: boolean;
  weeks: Extract<BuddyShareCard, { type: "active_learning_card" }>["weeks"];
}) {
  return (
    <div className={cn("grid gap-y-1", compact ? "grid-cols-[1.5rem_auto] gap-x-1.5" : "grid-cols-[2rem_auto] gap-x-2")}>
      <span aria-hidden="true" />
      <div className={cn("flex font-bold text-slate-400", compact ? "h-3 gap-0.5 text-[9px]" : "h-3.5 gap-0.5 text-[9px]")}>
        {weeks.map((week, weekIndex) => (
          <span key={weekIndex} className={cn("relative block shrink-0", compact ? "size-2" : "size-2.5")}>
            {getMonthLabel(week, weekIndex) ? <span className="absolute left-0 top-0">{getMonthLabel(week, weekIndex)}</span> : null}
          </span>
        ))}
      </div>
      <div className={cn("grid grid-rows-7 gap-0.5 text-right text-[9px] font-bold text-slate-400", compact ? "leading-2" : "leading-[10px]")}>
        {weekdayLabels.map((label, index) => <span key={index}>{label}</span>)}
      </div>
      <div className="flex gap-0.5">
        {weeks.map((week, weekIndex) => (
          <div key={weekIndex} className="grid grid-rows-7 gap-0.5">
            {week.map((day, dayIndex) => (
              <span
                key={`${day.key}-${weekIndex}-${dayIndex}`}
                aria-label={day.key ? `${day.key} 答题 ${day.count} 道` : undefined}
                className={cn(
                  "block shrink-0 border",
                  compact ? "size-2 rounded-[2px]" : "size-2.5 rounded-[2px]",
                  day.future ? "border-transparent bg-transparent" : heatmapLevelClasses[day.level] || heatmapLevelClasses[0]
                )}
                title={day.key ? `${day.key}：${day.count} 道` : undefined}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function formatOptionalMetric(value: number | undefined, unit: string) {
  return value === undefined ? "—" : `${value} ${unit}`;
}

function getMonthLabel(
  week: Extract<BuddyShareCard, { type: "active_learning_card" }>["weeks"][number],
  weekIndex: number
) {
  const labeledDay = week.find((day) => day.key && new Date(`${day.key}T00:00:00Z`).getUTCDate() === 1)
    || (weekIndex === 0 ? week.find((day) => day.key) : undefined);

  if (!labeledDay?.key) {
    return "";
  }

  return monthLabels[new Date(`${labeledDay.key}T00:00:00Z`).getUTCMonth()] || "";
}

function AnswerBox({ label, tone, value }: { label: string; tone: "danger" | "success" | "teal"; value: string }) {
  const toneClass = {
    danger: "bg-coral/10 text-coral",
    success: "bg-[#58cc02]/10 text-[#45a000]",
    teal: "bg-teal/10 text-teal"
  }[tone];

  return (
    <div className={cn("rounded-2xl p-3", toneClass)}>
      <p className="text-xs font-semibold opacity-80">{label}</p>
      <div className="mt-1 max-h-64 overflow-auto text-sm font-black leading-6">
        <RichTextContent className="[&_img]:max-h-56 [&_img]:object-contain" value={value} />
      </div>
    </div>
  );
}

function Metric({ icon, label, value }: { icon?: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-2 text-slate-400">
        {icon}
        <p className="text-xs font-bold">{label}</p>
      </div>
      <p className="mt-1 text-base font-black text-ink">{value}</p>
    </div>
  );
}
