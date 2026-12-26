import { normalizeWeeklyConfig } from "@/lib/weekly-config";
import { parseWeek, weekKey, weekRelease } from "@/lib/weekly-dates";
import type { WeeklySnapshot } from "@/lib/weekly-reports";

type Metric = [string, string];

export type WeeklyShareCard = {
  type: "weekly_report_card";
  week: string;
  title: string;
  poster: string;
  metrics: Metric[];
};

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds} 秒`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours && `${hours} 小时`, minutes && `${minutes} 分钟`].filter(Boolean).join(" ");
}

// Keep the preview, downloaded poster and published post in the same order.
export function weeklyMetrics(data: WeeklySnapshot): Metric[] {
  const seconds = data.seconds.reduce((total, value) => total + value, 0);
  return [
    seconds > 0 ? ["学习时长", formatDuration(seconds)] : ["学习天数", `${data.activeDays.filter(Boolean).length} 天`],
    ["答题次数", `${data.current.attempts} 次`],
    ["成功闯关", `${data.current.passed} 关`],
    ["重做答对", `${data.review.corrected} 道`]
  ];
}

// A publication request contains only the week and explicit choices. Never
// accept client-provided totals, author, artwork, text or a complete card.
export function weeklyShareRequest(input: unknown, now: Date) {
  if (!input || typeof input !== "object" || !("type" in input) || input.type !== "weekly_report_card" ||
      !("week" in input) || typeof input.week !== "string" ||
      !("fields" in input) || !Array.isArray(input.fields)) return null;
  const weekStart = parseWeek(input.week);
  const fields: unknown[] = input.fields;
  if (!weekStart || weekRelease(weekStart) > now || fields.length > 4 ||
      !fields.every((i): i is number => typeof i === "number" && Number.isInteger(i) && i >= 0 && i < 4) ||
      new Set(fields).size !== fields.length) return null;
  return { weekStart, fields };
}

export function weeklyShareCard(data: WeeklySnapshot, config: unknown, start: Date, fields: number[]): WeeklyShareCard {
  const { title, poster } = normalizeWeeklyConfig(config);
  return {
    type: "weekly_report_card",
    week: weekKey(start),
    title,
    poster,
    metrics: weeklyMetrics(data).filter((_, index) => fields.includes(index))
  };
}

// Feed readers are public. Project only the saved presentation fields, never
// merge in current defaults for metrics the student chose to hide.
export function readWeeklyShareCard(input: Record<string, unknown>): WeeklyShareCard | null {
  if (input.type !== "weekly_report_card" || typeof input.week !== "string" || !parseWeek(input.week) ||
      !Array.isArray(input.metrics) || input.metrics.length > 4) return null;
  const metrics: Metric[] = [];
  for (const pair of input.metrics) {
    if (!Array.isArray(pair) || pair.length !== 2 ||
        typeof pair[0] !== "string" || !["学习时长", "学习天数", "答题次数", "成功闯关", "重做答对"].includes(pair[0]) ||
        typeof pair[1] !== "string" || !/^\d{1,15} (?:小时(?: \d{1,2} 分钟)?|分钟|秒|天|次|关|道)$/.test(pair[1])) return null;
    metrics.push([pair[0], pair[1]]);
  }
  const { title, poster } = normalizeWeeklyConfig({ title: input.title, poster: input.poster });
  return { type: "weekly_report_card", week: input.week, title, poster, metrics };
}
