import { z } from "zod";

export const policyOptionKinds = { region: "地区与考试", category: "分类" } as const;
export const policyOptionKindSchema = z.enum(["region", "category"]);
export const policyOptionIdSchema = z.string().regex(/^[a-z0-9-]+$/).max(64);
export const policyOptionLabelSchema = z.string().trim().min(1).max(60);
export const policyYearSchema = z.coerce.number().int().min(2000).max(2100);

export const policyArticleSchema = z.object({
  title: z.string().trim().min(1).max(120),
  region: policyOptionIdSchema,
  examYear: policyYearSchema,
  category: policyOptionIdSchema,
  publishedAt: z.string().refine((value) => parsePolicyDateTime(value) !== null),
  author: z.string().trim().max(80).default(""),
  summary: z.string().trim().max(240).default(""),
  body: z.string().trim().min(1).max(60000),
  sourceName: z.string().trim().max(120),
  sourceUrl: z.string().trim().max(1000).refine((value) => {
    if (!value) return true;
    try {
      return ["http:", "https:"].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  })
});

export const policyProvinces = [
  { code: "beijing", label: "北京" },
  { code: "tianjin", label: "天津" },
  { code: "hebei", label: "河北" },
  { code: "shanxi", label: "山西" },
  { code: "neimenggu", label: "内蒙古" },
  { code: "liaoning", label: "辽宁" },
  { code: "jilin", label: "吉林" },
  { code: "heilongjiang", label: "黑龙江" },
  { code: "shanghai", label: "上海" },
  { code: "jiangsu", label: "江苏" },
  { code: "zhejiang", label: "浙江" },
  { code: "anhui", label: "安徽" },
  { code: "fujian", label: "福建" },
  { code: "jiangxi", label: "江西" },
  { code: "shandong", label: "山东" },
  { code: "henan", label: "河南" },
  { code: "hubei", label: "湖北" },
  { code: "hunan", label: "湖南" },
  { code: "guangdong", label: "广东" },
  { code: "guangxi", label: "广西" },
  { code: "hainan", label: "海南" },
  { code: "chongqing", label: "重庆" },
  { code: "sichuan", label: "四川" },
  { code: "guizhou", label: "贵州" },
  { code: "yunnan", label: "云南" },
  { code: "xizang", label: "西藏" },
  { code: "shaanxi", label: "陕西" },
  { code: "gansu", label: "甘肃" },
  { code: "qinghai", label: "青海" },
  { code: "ningxia", label: "宁夏" },
  { code: "xinjiang", label: "新疆" },
  { code: "xianggang", label: "香港" },
  { code: "aomen", label: "澳门" },
  { code: "taiwan", label: "台湾" },
] as const;
export const policyProvinceCodes = new Set<string>(policyProvinces.map((province) => province.code));

export const policyIndexPath = "/policies";
export const policyAdminPath = "/sxjvbcontrol/policies";
export const policySiteOrigin = "https://vibelearning.suxiaojin.com";

export function policyArticlePath(slug: string, provinceCode: string | null) {
  if (!provinceCode || !policyProvinceCodes.has(provinceCode)) throw new Error("政策资讯地区未配置省份");
  return `${policyIndexPath}/${provinceCode}/${slug}.html`;
}

export function policyArticleSlug(segment: string) {
  return /^([a-z0-9]+(?:-[a-z0-9]+)*)\.html$/.exec(segment)?.[1];
}

export function policyPageNumber(page?: string) {
  return page && /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1;
}

const policyDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", dateStyle: "short" });
const policyDateTime = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "short" });

export function policyDateLabel(date: Date) {
  return policyDate.format(date);
}

export function policyDateTimeLabel(date: Date) {
  return policyDateTime.format(date);
}

export function policyDateTimeInput(date: Date) {
  return policyDateTimeLabel(date).replace(" ", "T");
}

export function parsePolicyDateTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+08:00`);
  if (Number.isNaN(date.getTime()) || policyDateTimeInput(date) !== value) return null;
  return date;
}
