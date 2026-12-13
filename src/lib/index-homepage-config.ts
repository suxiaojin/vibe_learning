import { z } from "zod";
import { getLearningPathTheme, isLearningPathThemeKey } from "@/lib/learning-path-theme";

export const indexSections = [
  { key: "header", label: "页眉设计" },
  { key: "hero", label: "轮播图" },
  { key: "courses", label: "课程练习" },
  { key: "papers", label: "历年真题" },
  { key: "buddy", label: "学习搭子" },
  { key: "community", label: "一起上岸" },
  { key: "policies", label: "政策资讯" },
  { key: "footer", label: "页脚设计" }
] as const;

export const indexNavItems = [
  { id: "homepage-content", label: "首页" },
  { id: "course-practice", label: "课程练习" },
  { id: "past-papers", label: "历年真题" },
  { id: "study-buddy", label: "学习搭子" },
  { id: "community", label: "一起上岸" },
  { id: "policies", label: "政策资讯" }
] as const;

export const indexCourseSlots = 5;
export const indexMaterialSlots = 6;
export const indexCommunityMemberLimit = 20;
export const indexCommunityReasonLimit = 240;

const stockImages: Record<string, string> = {
  "hero-courses": "/images/homepage/index-courses.webp",
  "hero-papers": "/images/homepage/index-papers.webp",
  "hero-buddy": "/images/homepage/index-study-buddy.webp",
  "wechat-default": "/help-center-wechat-qr.png"
};

export function isIndexUploadSlot(slot: string) {
  return /^index-(header|hero|community|wechat|logo|course)-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(slot);
}

export function indexImageUrl(slot: string) {
  if (Object.hasOwn(stockImages, slot)) return stockImages[slot];
  return isIndexUploadSlot(slot) ? `/api/homepage/images/${slot}` : "";
}

const label = z.string().trim().min(1).max(80);
const optionalLabel = z.string().trim().max(80);
const description = z.string().trim().max(240);
const intervalSeconds = z.coerce.number().min(1).max(300).refine(Number.isFinite);
const image = z.object({
  slot: z.string().refine((value) => Boolean(indexImageUrl(value))),
  alt: z.string().trim().max(120)
});
const theme = z.string().refine((value) => value === "original" || isLearningPathThemeKey(value));
const selection = z.array(z.string().min(1).max(160));
const courseCards = z.array(z.object({
  slot: z.number().int().min(0).max(indexCourseSlots - 1),
  key: z.string().min(1).max(160),
  description,
  iconSlot: z.string().refine((value) => !value || (value.startsWith("index-course-") && isIndexUploadSlot(value))).optional()
})).max(indexCourseSlots);
const emailAddress = z.union([z.literal(""), z.string().trim().email().max(160)]);
const httpUrl = z.union([z.literal(""), z.string().trim().url().max(500).refine((value) => /^https?:\/\//i.test(value))]);
const communityMembers = z.array(z.object({
  userId: z.string().trim().min(1).max(80),
  reason: z.string().trim().min(1).max(indexCommunityReasonLimit)
})).max(indexCommunityMemberLimit)
  .refine((members) => new Set(members.map(({ userId }) => userId)).size === members.length)
  .default([]);

const defaultSubtitles = {
  courses: "按课程和知识点练习，集中复习薄弱环节。",
  papers: "按区域和课程查找历年考试真题，针对性练习和复习。",
  buddy: "公开项目中的 PDF 学习资料",
  community: "和同路人分享学习进度、备考经验和复习心得。",
  policies: "关注江苏专转本和河南专升本的招考信息。"
};

const defaultTitles = {
  courses: "课程练习",
  papers: "历年真题",
  buddy: "学习搭子",
  community: "一起上岸",
  policies: "政策资讯"
};
const defaultCommunityMembersTitle = "推荐用户";
const defaultBrowserTitle = "Vibe Learning - 专转本与专升本备考";
const defaultMetaDescription = "浏览江苏专转本与河南专升本的专项练习、历年真题、学习搭子和备考资讯。";

export const indexSectionSchemas = {
  header: z.object({
    theme, brand: label, login: label, register: label, nav: z.array(label).length(indexNavItems.length),
    browserTitle: label.default(defaultBrowserTitle),
    metaDescription: description.transform((value) => value || defaultMetaDescription).default(defaultMetaDescription),
    logo: z.string().refine((value) => !value || (value.startsWith("index-header-") && isIndexUploadSlot(value))).default("")
  }),
  hero: z.object({ seconds: intervalSeconds, images: z.array(image).min(1) }),
  courses: z.union([
    z.object({ title: label.default(defaultTitles.courses), subtitle: description, cards: courseCards }),
    courseCards.transform((cards) => ({ title: defaultTitles.courses, subtitle: defaultSubtitles.courses, cards }))
  ]),
  papers: z.union([
    z.object({ title: label.default(defaultTitles.papers), subtitle: description, paperIds: selection }),
    selection.transform((legacyCourseKeys) => ({ title: defaultTitles.papers, subtitle: defaultSubtitles.papers, paperIds: [], legacyCourseKeys }))
  ]),
  buddy: z.union([
    z.object({ title: label.default(defaultTitles.buddy), subtitle: description, projectKeys: selection }),
    selection.transform((projectKeys) => ({ title: defaultTitles.buddy, subtitle: defaultSubtitles.buddy, projectKeys }))
  ]),
  community: z.object({
    title: label.default(defaultTitles.community),
    subtitle: description.default(defaultSubtitles.community),
    seconds: intervalSeconds,
    images: z.array(image),
    membersTitle: label.default(defaultCommunityMembersTitle),
    members: communityMembers
  }),
  policies: z.object({ title: label.default(defaultTitles.policies), subtitle: description, featuredArticleId: z.string().max(80).default("") }),
  footer: z.object({
    theme, brand: optionalLabel, description, contactTitle: optionalLabel, emailLabel: optionalLabel, email: emailAddress,
    phone: z.string().trim().max(40).default("13770928380"),
    wechatTitle: optionalLabel, wechatImage: z.string().refine((value) => !value || Boolean(indexImageUrl(value))),
    logo: z.string().refine((value) => !value || Boolean(indexImageUrl(value))),
    showLogo: z.boolean(), bottomBrand: optionalLabel, icp: optionalLabel, icpUrl: httpUrl
  })
};

export type IndexSection = keyof typeof indexSectionSchemas;
export type IndexConfig = { [K in IndexSection]: z.infer<(typeof indexSectionSchemas)[K]> };
export type IndexImage = IndexConfig["hero"]["images"][number];

export const indexDefaults: IndexConfig = {
  header: {
    theme: "original", brand: "Vibe Learning", login: "登录", register: "注册", nav: indexNavItems.map(({ label }) => label),
    browserTitle: defaultBrowserTitle, metaDescription: defaultMetaDescription, logo: ""
  },
  hero: { seconds: 5.5, images: [
    { slot: "hero-courses", alt: "青绿色小狐狸沿着学习台阶走向旗帜" },
    { slot: "hero-papers", alt: "青绿色小狐狸在书桌前做练习卷" },
    { slot: "hero-buddy", alt: "青绿色小狐狸坐在台灯旁整理复习卡片" }
  ] },
  courses: { title: defaultTitles.courses, subtitle: defaultSubtitles.courses, cards: [] },
  papers: { title: defaultTitles.papers, subtitle: defaultSubtitles.papers, paperIds: [] },
  buddy: { title: defaultTitles.buddy, subtitle: defaultSubtitles.buddy, projectKeys: [] },
  community: { title: defaultTitles.community, subtitle: defaultSubtitles.community, seconds: 7.5, images: [], membersTitle: defaultCommunityMembersTitle, members: [] },
  policies: { title: defaultTitles.policies, subtitle: defaultSubtitles.policies, featuredArticleId: "" },
  footer: {
    theme: "original", brand: "Vibe Learning", description: "面向江苏专转本与河南专升本考生的备考学习平台。",
    contactTitle: "联系我们", emailLabel: "客服邮箱", email: "", phone: "13770928380", wechatTitle: "客服微信", wechatImage: "wechat-default",
    logo: "", showLogo: true, bottomBrand: "Vibe Learning", icp: "苏ICP备18028390号-1", icpUrl: ""
  }
};

export function indexSettingKey(section: IndexSection) {
  return `index:${section}`;
}

export function readIndexSection<K extends IndexSection>(content: unknown, section: K): IndexConfig[K] | undefined {
  if (!content || typeof content !== "object" || Array.isArray(content)) return undefined;
  const parsed = indexSectionSchemas[section].safeParse((content as Record<string, unknown>)[indexSettingKey(section)]);
  return parsed.success ? parsed.data as IndexConfig[K] : undefined;
}

export function indexThemeColor(themeKey: string) {
  return themeKey === "original" ? undefined : getLearningPathTheme(themeKey).strong;
}

export function indexCourseKey(regionId: string, kind: "public" | "major", id: string) {
  return `${regionId}:${kind}:${id}`;
}

export function getIndexFeaturedPaperIds(
  config: IndexConfig["papers"],
  groups: { courses: { key: string; papers: { id: string }[] }[] }[]
) {
  if (!("legacyCourseKeys" in config)) return config.paperIds;

  const courseKeys = new Set(config.legacyCourseKeys);
  return groups.flatMap(({ courses }) => courses.flatMap(({ key, papers }) =>
    courseKeys.has(key) ? papers.map(({ id }) => id) : []
  ));
}
