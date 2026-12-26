import { weekRelease } from "@/lib/weekly-dates";

export function beijingMinute(date: Date) {
  return new Date(+date + 8 * 3600000).toISOString().slice(0, 16);
}

export function publicationTime(weekStart: Date, now: Date, schedule: string | null) {
  if (schedule === null) return weekRelease(weekStart) <= now ? now : null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(schedule)) return null;
  const time = new Date(schedule + ":00+08:00");
  return Number.isFinite(+time) && beijingMinute(time) === schedule && time >= weekRelease(weekStart) && time > now ? time : null;
}

export function publicationStatus(publishedAt: Date | null, now: Date) {
  if (!publishedAt) return { text: "草稿", style: "bg-slate-100 text-slate-600" };
  return publishedAt > now
    ? { text: "定时发布", style: "bg-sky-50 text-sky-800" }
    : { text: "已发布", style: "bg-emerald-50 text-emerald-800" };
}
