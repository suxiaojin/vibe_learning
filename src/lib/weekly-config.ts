export const weeklyAdminPath = "/sxjvbcontrol/weekly-reports";
export const weeklyMediaPath = "/api/weekly-reports/media/";
export const weeklyImages = {
  morning: "第一幕 · 横屏封面",
  mobile: "第一幕 · 竖屏封面",
  desk: "第二幕 · 学习时光",
  papers: "第三幕 · 学习收获",
  evening: "第四幕 · 错题回放",
  night: "第五幕 · 同行的人",
  poster: "第六幕 · 海报插画"
} as const;

export type WeeklyImage = keyof typeof weeklyImages;
export type WeeklyConfig = Record<WeeklyImage, string> & {
  title: string;
  opening: string;
  closing: string;
  musicMode: "default" | "silent" | "custom";
  musicUrl: string;
};

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown, fallback: string, limit: number, min = 1) {
  const clean = typeof value === "string" ? value.trim() : "";
  return clean.length >= min && clean.length <= limit && !/[\u0000-\u001f\u007f<>]/.test(clean) ? clean : fallback;
}

function uploadedMedia(value: unknown) {
  return typeof value === "string" && value.startsWith(weeklyMediaPath) && /^[a-f0-9]{32}$/.test(value.slice(weeklyMediaPath.length)) ? value : "";
}

/** Only bundled images and our validated upload URLs can be embedded in the journal. */
export function normalizeWeeklyConfig(input: unknown): WeeklyConfig {
  const raw = record(input);
  const image = (name: Exclude<WeeklyImage, "poster">) => uploadedMedia(raw[name]) || `/weekly/${name}.webp`;
  const morning = image("morning");
  const musicUrl = uploadedMedia(raw.musicUrl);
  return {
    title: text(raw.title, "向光而行", 8, 2),
    opening: text(raw.opening, "这一周，有些进步值得被看见。", 28),
    closing: text(raw.closing, "带上这份小小的笃定，下周见。", 28),
    morning,
    mobile: image("mobile"),
    desk: image("desk"),
    papers: image("papers"),
    evening: image("evening"),
    night: image("night"),
    poster: uploadedMedia(raw.poster) || morning,
    musicMode: raw.musicMode === "silent" ? "silent" : raw.musicMode === "custom" && musicUrl ? "custom" : "default",
    musicUrl
  };
}

export function hasWeeklyDraft(input: unknown) {
  return typeof record(input).draft === "object" && record(input).draft !== null && !Array.isArray(record(input).draft);
}

/** Admin-only preview. Publishing copies the draft into the top-level configuration. */
export function readWeeklyDraft(input: unknown): WeeklyConfig {
  return normalizeWeeklyConfig(hasWeeklyDraft(input) ? record(input).draft : input);
}
