import type { CSSProperties } from "react";
import { z } from "zod";
import { studentNavIconSlots, type StudentNavIconKey } from "@/lib/student-nav-icons";

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const themeAreas = [
  { key: "learning", label: "学习与课程" },
  { key: "community", label: "学习搭子与一起上岸" },
  { key: "profile", label: "个人档案、通知与设置" },
  { key: "auth", label: "登录与注册" },
  { key: "public", label: "网站首页与公开页面" }
] as const;
export const themeAreaKeys = ["learning", "community", "profile", "auth", "public"] as const;
export const themeLoginHeroOptions = [
  { key: "inherit", label: "跟随原登录页图片" },
  { key: "new-year-01", label: "方案一 · 新年启航" },
  { key: "new-year-02", label: "方案二 · 逐梦新程" }
] as const;
const themeLoginHeroReference = z.union([z.enum(["inherit", "new-year-01", "new-year-02"]), z.string().uuid()]);
const themeNavIconReference = z.union([z.enum(["inherit", "new-year"]), z.string().uuid()]);
const themeNavIconsSchema = z.object({
  learn: themeNavIconReference,
  "course-center": themeNavIconReference,
  "study-buddy": themeNavIconReference,
  "buddy-circle": themeNavIconReference,
  profile: themeNavIconReference,
  more: themeNavIconReference
});
const builtinAssetRoot = "/student-themes/new-year-2027";
const builtinLoginHeroUrls = {
  "new-year-01": `${builtinAssetRoot}/login/login-hero-01-new-year-journey.webp`,
  "new-year-02": `${builtinAssetRoot}/login/login-hero-02-book-of-dreams.webp`
};
const builtinNavIconUrls: Record<StudentNavIconKey, string> = {
  learn: `${builtinAssetRoot}/navigation/01-learn.png`,
  "course-center": `${builtinAssetRoot}/navigation/02-course-center.png`,
  "study-buddy": `${builtinAssetRoot}/navigation/03-study-buddy.png`,
  "buddy-circle": `${builtinAssetRoot}/navigation/04-buddy-circle.png`,
  profile: `${builtinAssetRoot}/navigation/05-profile.png`,
  more: `${builtinAssetRoot}/navigation/06-more.png`
};
const makeThemeNavIcons = (value: "inherit" | "new-year") => Object.fromEntries(
  studentNavIconSlots.map((slot) => [slot.key, value])
) as z.infer<typeof themeNavIconsSchema>;
export const inheritedThemeNavIcons = makeThemeNavIcons("inherit");
export const newYearThemeNavIcons = makeThemeNavIcons("new-year");
export const newYearThemeId = "new-year-2027";

export const themeConfigSchema = z.object({
  primary: hexColor,
  accent: hexColor,
  background: hexColor,
  surface: hexColor,
  decoration: z.enum(["none", "fireworks", "spring", "snow"]),
  motion: z.boolean(),
  greetingTitle: z.string().trim().max(80),
  greetingSubtitle: z.string().trim().max(150),
  yearMark: z.string().trim().max(12),
  backgroundAssetId: z.string().uuid().nullable(),
  loginHero: themeLoginHeroReference,
  navIcons: themeNavIconsSchema,
  areas: z.array(z.enum(themeAreaKeys)).min(1)
});
export type StudentThemeConfig = z.infer<typeof themeConfigSchema>;
export type StudentThemeBaseMedia = {
  loginHeroUrl: string;
  navIconUrls: Record<StudentNavIconKey, string | null>;
};
export type StudentThemeAssetKind = "background" | "login" | "nav-icon";

// Published releases and drafts from before themed media existed inherit the
// new built-in assets only for the original New Year preset.
export function resolveStoredStudentThemeConfig(value: unknown, themeId: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return themeConfigSchema.safeParse(value);
  const record = value as Record<string, unknown>;
  const isNewYear = themeId === newYearThemeId;
  const defaults = isNewYear ? newYearThemeNavIcons : inheritedThemeNavIcons;
  const storedIcons = record.navIcons;
  const navIcons = storedIcons === undefined ? defaults
    : storedIcons && typeof storedIcons === "object" && !Array.isArray(storedIcons)
      ? { ...defaults, ...storedIcons } : storedIcons;
  return themeConfigSchema.safeParse({
    loginHero: isNewYear ? "new-year-01" : "inherit",
    ...record,
    navIcons
  });
}

function uploadedThemeAssetUrl(reference?: string | null) {
  return reference && z.string().uuid().safeParse(reference).success ? `/api/student-theme/assets/${reference}` : null;
}

export function getThemeLoginHeroUrl(config?: StudentThemeConfig | null) {
  const reference = config?.loginHero;
  if (reference === "new-year-01" || reference === "new-year-02") return builtinLoginHeroUrls[reference];
  return uploadedThemeAssetUrl(reference);
}

export function getThemeNavIconUrl(config: StudentThemeConfig | null | undefined, key: StudentNavIconKey) {
  const reference = config?.navIcons?.[key];
  if (reference === "new-year") return builtinNavIconUrls[key];
  return uploadedThemeAssetUrl(reference);
}

export function getUploadedStudentThemeAssetIds(config: StudentThemeConfig) {
  return [...new Set([config.backgroundAssetId, config.loginHero, ...Object.values(config.navIcons)]
    .filter((reference): reference is string => Boolean(reference && uploadedThemeAssetUrl(reference))))];
}
export const themePlanSchema = z.object({
  mode: z.enum(["now", "scheduled"]),
  startsAt: z.string().max(16),
  endsAt: z.string().max(16)
});
export type StudentThemePlan = z.infer<typeof themePlanSchema>;
export const defaultThemePlan: StudentThemePlan = { mode: "now", startsAt: "", endsAt: "" };
export type StudentThemeDraft = { id: string; name: string; description: string; config: StudentThemeConfig; plan: StudentThemePlan; updatedAt: string | null };
export type StudentThemeReleaseView = {
  id: string;
  themeId: string;
  name: string;
  config: StudentThemeConfig;
  startsAt: string;
  endsAt: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  createdAt: string;
  createdBy: string;
};
export type ActiveStudentTheme = { id: string; name: string; config: StudentThemeConfig; releaseId: string };

export const classicThemeId = "classic";
export const classicThemeConfig: StudentThemeConfig = {
  primary: "#1F9D8A", accent: "#FFC857", background: "#F4F7FB", surface: "#FFFFFF",
  decoration: "none", motion: false, greetingTitle: "", greetingSubtitle: "", yearMark: "",
  backgroundAssetId: null, loginHero: "inherit", navIcons: inheritedThemeNavIcons, areas: [...themeAreaKeys]
};
export const classicTheme: StudentThemeDraft = {
  id: classicThemeId, name: "经典默认", description: "跟随当前系统的原始外观配置", config: classicThemeConfig, plan: defaultThemePlan, updatedAt: null
};
export const presetThemes: StudentThemeDraft[] = [
  {
    id: newYearThemeId, name: "新年启航", description: "2027 元旦 · 烟花、星光与暖金色",
    updatedAt: null, plan: defaultThemePlan,
    config: {
      ...classicThemeConfig, primary: "#D94A42", accent: "#E9B85C", background: "#FFF8F2",
      decoration: "fireworks", motion: true, greetingTitle: "2027，新年快乐！",
      greetingSubtitle: "新的一年，继续向梦想出发。", yearMark: "2027",
      loginHero: "new-year-01", navIcons: newYearThemeNavIcons
    }
  },
  {
    id: "spring-festival", name: "新春纳福", description: "传统新春 · 朱红与暖金",
    updatedAt: null, plan: defaultThemePlan,
    config: {
      ...classicThemeConfig, primary: "#C93835", accent: "#E6B85D", background: "#FFF5EC",
      decoration: "spring", greetingTitle: "新春快乐！", greetingSubtitle: "愿你学有所成，奔赴梦想。"
    }
  },
  {
    id: "winter", name: "冬日陪伴", description: "冬日 · 冰蓝与雪花",
    updatedAt: null, plan: defaultThemePlan,
    config: {
      ...classicThemeConfig, primary: "#3978B9", accent: "#7CBBDC", background: "#F1F8FF",
      decoration: "snow", greetingTitle: "冬日温暖，学习不停", greetingSubtitle: "每一步努力，都离梦想更近。"
    }
  }
];

export function isStudentThemeAnswerPage(pathname: string) {
  const path = pathname.replace(/\/+$/, "") || "/";
  const challenge = path !== "/learn/stages" && /^\/learn\/(?:guest\/)?[^/]+$/.test(path);
  const practice = /^\/mock-tests\/special\/(?:past\/)?[^/]+$/.test(path);
  const guestPaper = /^\/past-exams\/guest\/[^/]+$/.test(path);
  return challenge || practice || guestPaper;
}

export function getThemeArea(pathname: string): (typeof themeAreaKeys)[number] | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path.startsWith("/sxjvbcontrol") || path.startsWith("/api")) return null;
  if (isStudentThemeAnswerPage(path) || /^\/learn\/(?:guest\/)?[^/]+\/result$/.test(path)) return "learning";
  if (path === "/mock-tests/special" || path === "/mock-tests/quick") return "learning";
  if (path.startsWith("/mock-tests") || path.startsWith("/past-exams")) return null;
  if (path === "/learn" || path === "/learn/stages" || /^\/learn\/[^/]+\/guide$/.test(path) || path.startsWith("/course-center")) return "learning";
  if (path.startsWith("/learn/")) return null;
  if (path.startsWith("/study-buddy") || path.startsWith("/buddy-circle")) return "community";
  if (["/me", "/students", "/settings", "/notifications", "/help"].some((prefix) => path === prefix || path.startsWith(prefix + "/"))) return "profile";
  if (["/login", "/register", "/forgot-password"].includes(path)) return "auth";
  return "public";
}

function colorChannels(hex: string) {
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
}

function blend(hex: string, against: string, factor: number) {
  const other = colorChannels(against);
  return "#" + colorChannels(hex).map((value, index) => Math.round(value * (1 - factor) + other[index] * factor).toString(16).padStart(2, "0")).join("");
}

function luminance(hex: string) {
  return colorChannels(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
}

function brandColor(primary: string) {
  let color = primary;
  // White action labels remain legible even when the administrator selects a pale brand color.
  for (let i = 0; i < 15 && (1.05 / (luminance(color) + 0.05)) < 4.5; i++) color = blend(color, "#000000", 0.09);
  return color;
}

export function getStudentThemeStyle(config: StudentThemeConfig): CSSProperties {
  const brand = brandColor(config.primary);
  return {
    "--student-brand-rgb": colorChannels(brand).join(" "),
    "--student-mist-rgb": colorChannels(config.background).join(" "),
    "--student-surface-rgb": colorChannels(config.surface).join(" "),
    "--theme-primary": config.primary,
    "--theme-brand": brand,
    "--theme-strong": blend(brand, "#000000", 0.2),
    "--theme-accent": config.accent,
    "--theme-ring": config.accent + "55",
    "--theme-muted": blend(config.primary, "#FFFFFF", 0.9),
    "--theme-icon-muted": config.primary + "26",
    "--theme-background": config.background,
    "--theme-surface": config.surface,
    "--theme-art-image": config.backgroundAssetId ? `url("/api/student-theme/assets/${config.backgroundAssetId}")` : "none"
  } as CSSProperties;
}

// Keep quiz controls, question surfaces and correctness feedback on their existing palette.
export function getStudentAnswerThemeStyle(config: StudentThemeConfig): CSSProperties {
  return {
    "--student-mist-rgb": colorChannels(config.background).join(" "),
    "--theme-background": config.background
  } as CSSProperties;
}

export function getThemeReleaseStatus(release: StudentThemeReleaseView, now = Date.now()) {
  if (release.cancelledAt) return "cancelled";
  if (new Date(release.startsAt).getTime() > now) return "scheduled";
  if (release.endsAt && new Date(release.endsAt).getTime() <= now) return "ended";
  return "active";
}

// Schedule inputs are always in China Standard Time, regardless of browser or server locale.
export function parseThemeScheduleTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value + ":00+08:00");
  if (!Number.isFinite(date.getTime())) return null;
  if (new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 16) !== value) return null;
  return date;
}

export function formatThemeTime(value: string | null) {
  if (!value) return "长期生效";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).format(new Date(value));
}
