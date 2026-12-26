import type { WeeklySnapshot } from "./weekly-reports";
import type { WeeklyConfig } from "./weekly-config";
import type { getReviewDetail } from "./weekly-review";
import { weekKey, weekLabel } from "./weekly-dates";
import { weeklyMetrics } from "./weekly-share";

type ReviewDetail = Awaited<ReturnType<typeof getReviewDetail>>;
const sum = (items: number[]) => items.reduce((a,b) => a+b, 0);
const duration = (s: number) => s < 60 ? s + " 秒" : (s >= 3600 ? Math.floor(s/3600) + " 小时 " : "") + Math.floor(s%3600/60) + " 分钟";
const time = (at: string) => new Date(+new Date(at) + 8 * 3600000).toISOString().slice(5,16).replace("-", ".").replace("T", " ");
const cut = (value: string, n: number) => [...value].length > n ? [...value].slice(0,n-1).join("") + "…" : value;

export function compare(value: number|null, previous: number|null, unit: string, first: boolean) {
  if (value === null) return "暂无判分记录";
  if (first || previous === null) return "暂无上周对比";
  const delta = Math.round((value-previous)*10) / 10;
  if (delta === 0) return "与上周持平";
  const verb = unit === "%" ? delta > 0 ? "提升" : "下降" : delta > 0 ? "多" : "少";
  return "较上周" + verb + " " + Math.abs(delta) + " " + (unit === "%" ? "个百分点" : unit);
}

export function weeklyView(start: Date, config: WeeklyConfig, data: WeeklySnapshot, detail: ReviewDetail, preview = false) {
  const { current, previous, review, peers, milestone, activeDays, seconds } = data;
  const first = data.number === 1;
  const active = activeDays.filter(Boolean).length;
  const total = sum(seconds);
  const timed = total > 0;
  const durationUnit = total >= 3600 ? 3600 : total >= 60 ? 60 : 1;
  const bars = timed ? seconds : data.dailyAttempts;
  const days = bars.map((count,i) => {
    const day = "周" + "一二三四五六日"[i];
    const answers = data.dailyAttempts[i];
    const items = [seconds[i] ? "活跃学习 " + duration(seconds[i]) : "", answers ? "答题 " + answers + " 次" : ""].filter(Boolean);
    return {
      count, day,
      label: timed && count ? count < 60 ? "<1" : String(Math.floor(count / 60)) : String(count),
      detail: day + " · " + (items.join("，") || (activeDays[i] ? "留下了学习记录。" : "当天没有可统计的学习记录。"))
    };
  });
  const units = [
    ["首答正确率","accuracy","%"], ["成功闯关","passed","关"], ["真题交卷","papers","次"],
    ["专项答题","special","次"], ["AI 答疑","ai","次"], ["不同题目","uniqueQuestions","道"]
  ] as const;
  const stats = units.map(([title,key,unit]) => ({
    title, unit, value: current[key], comparison: compare(current[key], previous[key], unit, first)
  }));
  const timeDelta = total - data.previousSeconds;
  const sample = review.sample;
  const history = sample?.history.map(row => ({ correct:row.correct, at:time(row.at) })) ?? [];
  const lastCorrect = history.at(-1)?.correct;
  const nickname = cut(data.nickname, 7);
  const retryMessage = review.corrected ? "这一次，你答对了。" : "每次回看，都是一次练习。";
  const signoff = review.corrected ? "这周重做的错题里，有 " + review.corrected + " 道，最后一次你答对了。"
    : active ? "这一周，有 " + active + " 天留下了你的学习足迹。" : "留一张书签，下一次从熟悉的地方开始。";
  return {
    preview, config, nickname, age:data.age, active, signoff,
    opening: !active && config.opening === "这一周，有些进步值得被看见。" ? "好久不见，留一页给慢下来的这周。" : config.opening,
    week: weekKey(start), date: weekLabel(start), number: data.number, volume: String(data.number).padStart(3,"0"),
    days, timed, firstValue: timed ? Math.floor(total/durationUnit) : current.attempts,
    firstUnit: timed ? durationUnit === 3600 ? "小时" : durationUnit === 60 ? "分钟" : "秒" : "次答题",
    minutes: timed && durationUnit === 3600 ? Math.floor(total%3600/60) : null,
    timeHint: timed ? data.previousSeconds ?
      timeDelta === 0 ? "活跃时间与上周持平" : "比上周" + (timeDelta > 0 ? "多 " : "少 ") + duration(Math.abs(timeDelta))
      : "仅统计计时功能启用后的前台活跃时间"
      : "本周没有有效计时记录，以下展示每日答题次数",
    attempts: current.attempts, attemptsChange: compare(current.attempts, previous.attempts, "次", first),
    stats, totalAttempts:data.totalAttempts,
    milestone: milestone ? { count:milestone.count, time:time(milestone.at) } : null,
    review: {
      retried: review.retried, corrected: review.corrected, sample: !!sample,
      title:sample?.title || "本周回顾", history, retryMessage, detail,
      note: lastCorrect ? "上一次在这里停下，这一回，你答对了。" : "这道题还可以再试一次。"
    },
    peers, metrics:weeklyMetrics(data)
  };
}
export type WeeklyView = ReturnType<typeof weeklyView>;
