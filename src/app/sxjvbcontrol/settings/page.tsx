import Link from "next/link";
import { redirect } from "next/navigation";
import { ImageUp, Plus, Save, Trash2 } from "lucide-react";
import type { ShareCopyContext } from "@prisma/client";
import {
  createShareCopyPhrase,
  createShareCopyStyle,
  deleteShareCopyPhrase,
  deleteShareCopyStyle,
  updateShareCopyPhrase,
  updateShareCopyStyle,
  updateStudyBuddyHeroEffectSettings,
  updateStudyBuddyHeroImageSettings,
  updateStudyBuddyHeroTitleSettings,
  updateAdminPassword,
  updateSystemSettings,
  updateBrowserTabSettings,
  updateStudentNavIcons,
  updateStudentLearningTypographySettings
} from "@/app/sxjvbcontrol/actions";
import { AdminAgreementSettings } from "@/components/admin-agreement-settings";
import { getHomepagePastExamCatalog, listIndexPastExamGroups } from "@/app/_homepage/homepage-past-exam-data";
import { AdminIndexHomepageSettings } from "@/components/admin-index-homepage-settings";
import { listPolicyFeatureOptions, listPolicyOptions } from "@/lib/policy-articles";
import { AdminSettingsSectionLayout } from "@/components/admin-settings-section-layout";
import { AdminDiamondRuleSettings } from "@/components/admin-diamond-rule-settings";
import { AdminLearningPathThemeSettings } from "@/components/admin-learning-path-theme-settings";
import { AdminProfileBackgroundUploadForm } from "@/components/admin-profile-background-upload-form";
import { AdminRechargeQrUploadForm } from "@/components/admin-recharge-qr-upload-form";
import { AdminStudentNavIcons } from "@/components/admin-student-nav-icons";
import { AdminMajorCourseIcons } from "@/components/admin-major-course-icons";
import { AdminStudentLearningTypography } from "@/components/admin-student-learning-typography";
import { AdminSocialFollowRecommendations } from "@/components/admin-social-follow-recommendations";
import { BuddyCommentsPanel } from "./buddy-comments-panel";
import { requireAdmin } from "@/lib/auth";
import { listDiamondRuleSettings } from "@/lib/diamond-rules";
import { prisma } from "@/lib/prisma";
import { isShareCopyContext, shareCopyContextLabels } from "@/lib/share-copy";
import { studyBuddyHeroEffectOptions } from "@/lib/study-buddy-title-effects";
import { getSystemSettings } from "@/lib/system-settings";
import { getIndexConfig, listIndexBuddyProjects, listIndexCommunityMembers, listIndexCourseRegions } from "@/lib/index-homepage";
import { parseSocialFollowRecommendationRules } from "@/lib/social-follow-recommendations";
import { cn } from "@/lib/utils";
import parserVersionRegistry from "@/lib/question-pdf-parser-versions.json";
import { parserVersionStatuses } from "@/lib/question-pdf-parser-versions";

type SettingsTab = "login" | "homepage" | "admin" | "agreements" | "study-buddy" | "buddy-comments" | "share-copy" | "diamonds" | "question-parser";

const tabs: Array<{ key: SettingsTab; label: string }> = [
  { key: "login", label: "登录页配置" },
  { key: "homepage", label: "首页配置" },
  { key: "admin", label: "管理员配置" },
  { key: "agreements", label: "协议内容" },
  { key: "study-buddy", label: "学习搭子" },
  { key: "buddy-comments", label: "动态评论管理" },
  { key: "share-copy", label: "分享文案" },
  { key: "diamonds", label: "钻石设置" },
  { key: "question-parser", label: "题库解析" }
];

const noticeText: Record<string, string> = {
  "index-settings-saved": "首页配置已保存，刷新 /index 后可查看。",
  "policy-option-saved": "政策资讯选项已保存。",
  "policy-option-removed": "选项已从可选列表移除，已有文章保留原标签。",
  saved: "系统设置已保存。",
  "homepage-text-saved": "首页文字已保存。",
  "homepage-image-saved": "首页图片已保存。",
  "homepage-media-saved": "首页图片或视频已保存。",
  "homepage-image-restored": "已恢复默认图片。",
  "admin-password-saved": "管理员 admin 登录密码已更新。",
  "browser-tab-settings-saved": "浏览器标签页文字和图标已保存。",
  "student-nav-icons-saved": "学生端导航图标已保存。",
  "student-nav-icons-unchanged": "没有选择新的导航图标，也没有勾选恢复默认。",
  "course-center-major-icon-saved": "课程中心专业图标已保存。",
  "course-center-major-icon-unchanged": "未选择新图标，也没有勾选恢复默认。",
  "student-learning-typography-saved": "学生端字体和字号设置已保存。",
  "diamond-recharge-qr-saved": "钻石充值客服二维码已保存。",
  "profile-homepage-background-saved": "个人主页背景图已保存，并已覆盖当前用户的背景显示。",
  "social-recommendations-saved": "推荐关注设置已保存。",
  "study-buddy-hero-image-saved": "顶部动画已保存。",
  "study-buddy-hero-title-saved": "顶部标题已保存。",
  "study-buddy-hero-effect-saved": "标题效果已保存。",
  "share-copy-saved": "分享文案已保存。",
  "diamond-rule-saved": "钻石规则已保存，后续新事件将使用最新配置。"
};

const errorText: Record<string, string> = {
  "index-settings-invalid": "请检查这一栏的必填内容、轮播时间和选择项。题库、项目或图片状态变化时，请刷新后重新选择。",
  "policy-option-invalid": "请选择有效的选项，并填写 1 至 60 字的名称。",
  "policy-option-duplicate": "已有同名选项，请使用其他名称。",
  "homepage-text-invalid": "请检查首页文字：每项均需填写，普通文字最多 80 字，说明文字最多 240 字。",
  "homepage-image-required": "请选择要上传的首页图片。",
  "homepage-image-invalid": "请上传有效的 PNG、JPG 或 WebP 图片。",
  "homepage-image-too-large": "首页图片上传不超过 5MB，处理后不超过 1MB。",
  "homepage-media-required": "请选择要上传的首页图片或 MP4 视频。",
  "homepage-media-invalid": "请上传有效的 PNG、JPG、WebP 图片或 MP4 视频。",
  "homepage-video-invalid": "请上传包含视频画面的有效 MP4 文件，建议使用 H.264 编码。",
  "homepage-video-too-large": "首页 MP4 视频不超过 50MB。",
  "admin-password-required": "请完整填写当前密码、新密码和确认密码。",
  "admin-password-too-short": "管理员新密码至少需要 8 位。",
  "admin-password-too-long": "管理员新密码不能超过 72 个 UTF-8 字节。",
  "admin-password-mismatch": "两次输入的新密码不一致。",
  "admin-current-password-invalid": "当前密码不正确。",
  "admin-password-unchanged": "新密码不能与当前密码相同。",
  "admin-account-not-found": "未找到可修改的管理员 admin 账号。",
  "browser-tab-title-required": "请填写浏览器标签页文字。",
  "browser-tab-title-too-long": "浏览器标签页文字不能超过 60 个字符。",
  "invalid-browser-tab-icon-type": "请上传有效的 PNG 或 ICO 图标。",
  "browser-tab-icon-too-large": "浏览器标签页图标不能超过 512KB。",
  "invalid-student-nav-icon-type": "学生端导航图标仅支持 PNG 或 WebP。",
  "student-nav-icon-too-large": "单个学生端导航图标不能超过 512KB。",
  "invalid-student-nav-icon-image": "图片无法读取，请更换有效的 PNG 或 WebP 文件。",
  "course-center-major-icon-not-found": "该专业不存在或已被删除，请刷新后重试。",
  "invalid-course-center-major-icon-type": "专业图标仅支持 PNG 或 WebP。",
  "course-center-major-icon-too-large": "专业图标不能超过 512KB。",
  "invalid-course-center-major-icon-image": "图片无法读取，请更换有效的 PNG 或 WebP 文件。",
  "invalid-student-learning-typography": "字体或字号选项无效，请重新选择。",
  "image-too-large": "图片不能超过 5MB。",
  "invalid-image-type": "请上传 PNG、JPG、WEBP 或 GIF 图片。",
  "diamond-recharge-qr-required": "请选择要上传的钻石充值客服二维码。",
  "invalid-diamond-recharge-qr-type": "钻石充值客服二维码仅支持 PNG、JPG 或 WEBP 图片。",
  "diamond-recharge-qr-too-large": "钻石充值客服二维码不能超过 2MB。",
  "profile-homepage-background-required": "请选择要上传的个人主页背景图。",
  "invalid-profile-homepage-background-type": "个人主页背景图仅支持 PNG、JPG 或 WEBP 图片。",
  "profile-homepage-background-too-large": "个人主页背景图不能超过 2MB。",
  "invalid-study-buddy-hero-image-type": "请上传 WEBP 图片或动画。",
  "study-buddy-hero-image-too-large": "学习搭子顶部动画不能超过 5MB。",
  "invalid-diamond-rule": "钻石规则不存在或尚未接入代码。",
  "invalid-diamond-rule-amount": "钻石数量必须是 1 到 1,000,000 之间的整数。",
  "social-recommendations-invalid": "推荐用户或适用范围无效，请检查后重试。"
};

const marketingIconOptions = [
  { value: "gift", label: "礼物" },
  { value: "sparkles", label: "星光" },
  { value: "book", label: "书本" },
  { value: "graduation", label: "学士帽" },
  { value: "trophy", label: "奖杯" }
];

function resolveTab(value?: string): SettingsTab {
  return tabs.some((tab) => tab.key === value) ? (value as SettingsTab) : "login";
}

function resolveAdminSettingsSection(notice?: string, error?: string) {
  const result = notice || error || "";
  if (result.startsWith("admin-password-") || result.startsWith("admin-current-password-") || result === "admin-account-not-found") return "admin-account";
  if (result.startsWith("browser-tab-") || result === "invalid-browser-tab-icon-type") return "browser-tab";
  if (result.startsWith("student-nav-icons-") || result.startsWith("invalid-student-nav-icon-")) return "student-nav";
  if (result.startsWith("course-center-major-icon-") || result.startsWith("invalid-course-center-major-icon-")) return "course-major-icons";
  if (result.startsWith("student-learning-typography-") || result === "invalid-student-learning-typography") return "learning-typography";
  if (result.startsWith("diamond-recharge-qr-")) return "diamond-recharge";
  if (result.startsWith("profile-homepage-background-") || result === "invalid-profile-homepage-background-type" || result === "image-too-large" || result === "invalid-image-type") return "profile-page";
  if (result.startsWith("social-recommendations-")) return "social-recommendations";
  if (result === "saved") return "learning-page";
  return "admin-account";
}

function resolveShareCopyContext(value?: string): ShareCopyContext {
  return value && isShareCopyContext(value) ? value : "question_correct";
}

function FieldBlock({
  children,
  description,
  label
}: {
  children: React.ReactNode;
  description?: string;
  label: React.ReactNode;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {description ? <p className="mt-1.5 text-xs font-semibold text-slate-500">{description}</p> : null}
    </div>
  );
}

export default async function AdminSettingsPage({
  searchParams
}: {
  searchParams?: Promise<{
    context?: string;
    notice?: string;
    error?: string;
    tab?: string;
    q?: string;
    status?: string;
    page?: string;
    homeSection?: string;
    promptProfileId?: string;
    promptVersionId?: string;
    promptQuery?: string;
    promptStatus?: string;
  }>;
}) {
  await requireAdmin();
  const [settings, params] = await Promise.all([getSystemSettings(), searchParams]);
  if (params?.tab === "prompt") {
    const query = new URLSearchParams();
    for (const key of ["notice", "error", "promptProfileId", "promptVersionId", "promptQuery", "promptStatus"] as const) {
      const value = params[key];
      if (value) {
        query.set(key, value);
      }
    }
    redirect(`/sxjvbcontrol/prompt-settings${query.size ? `?${query.toString()}` : ""}`);
  }
  const activeTab = resolveTab(params?.tab);
  const parserVersions = activeTab === "question-parser" ? await parserVersionStatuses() : [];
  const homepageConfig = activeTab === "homepage"
    ? await Promise.all([getIndexConfig(), listIndexCourseRegions(), getHomepagePastExamCatalog(), listIndexBuddyProjects(), listPolicyFeatureOptions(), listPolicyOptions()])
    : null;
  const communityMemberLabels = homepageConfig
    ? (await listIndexCommunityMembers(homepageConfig[0].community.members)).map(({ id, nickname }) => ({ id, nickname }))
    : [];
  const changelogs = activeTab === "agreements" ? await prisma.changelogEntry.findMany({
    orderBy: [{ releaseDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "desc" }]
  }) : [];
  const activeShareContext = resolveShareCopyContext(params?.context);
  const shareCopyStyles = activeTab === "share-copy"
    ? await prisma.shareCopyStyle.findMany({
        where: { context: activeShareContext },
        include: {
          phrases: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
          }
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
      })
    : [];
  const diamondRules = activeTab === "diamonds" ? await listDiamondRuleSettings() : [];
  const [majors, recommendationRegions, recommendationStudents, recommendationSetting] = activeTab === "admin"
    ? await Promise.all([
        prisma.major.findMany({
          select: { id: true, name: true, status: true, courseCenterIconKey: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
        }),
        prisma.region.findMany({
          select: { province: true, studySystem: true },
          orderBy: [{ province: "asc" }, { studySystem: "asc" }]
        }),
        prisma.user.findMany({
          where: { role: "student" },
          orderBy: { username: "asc" },
          select: { id: true, username: true, status: true, studentProfile: { select: { nickname: true } } }
        }),
        prisma.systemSetting.findUnique({
          where: { id: "default" }, select: { buddyFollowRecommendations: true }
        })
      ])
    : [[], [], [], null];
  const socialRecommendationRules = parseSocialFollowRecommendationRules(recommendationSetting?.buddyFollowRecommendations);
  const notice = params?.notice ? noticeText[params.notice] : null;
  const error = params?.error ? errorText[params.error] : null;

  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-ink">系统设置</h1>
          <p className="mt-1 text-sm font-semibold text-slate-500">管理用户端内容、管理员配置、学习搭子和钻石规则。</p>
        </div>
        {activeTab === "login" ? (
          <Link className="secondary-button rounded-none" href="/login" target="_blank">
            预览登录页
          </Link>
        ) : null}
      </header>

      <nav className="flex gap-8 overflow-x-auto whitespace-nowrap border-b border-slate-200 text-sm font-bold text-slate-600" aria-label="系统设置导航">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            className={cn(
              "border-b-2 px-0 py-3 transition hover:border-teal hover:text-teal",
              activeTab === tab.key ? "border-teal text-ink" : "border-transparent"
            )}
            href={`/sxjvbcontrol/settings?tab=${tab.key}`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {notice ? <div className="rounded border border-teal/20 bg-teal/10 p-3 text-sm font-semibold text-teal">{notice}</div> : null}
      {error ? <div className="rounded border border-red-100 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</div> : null}

      {activeTab === "buddy-comments" ? <BuddyCommentsPanel params={params ?? {}} /> : null}

      {activeTab === "login" ? <form action={updateSystemSettings} className="space-y-4">
        <input name="returnTab" type="hidden" value="login" />
        <section className={cn(activeTab === "login" ? "grid gap-4 xl:grid-cols-[360px_1fr]" : "hidden")}>
          <aside className="border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-black text-ink">当前登录图片</h2>
            <div className="mt-4 overflow-hidden border border-slate-200 bg-slate-100">
              <img alt="当前登录页图片" className="aspect-[3/4] w-full object-cover" src={settings.loginHeroImageUrl} />
            </div>
            <p className="mt-3 text-xs font-semibold leading-5 text-slate-500">建议上传竖版学习主题图片，登录页和注册页都会使用这张图。</p>
          </aside>

          <section className="border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-black text-ink">登录页配置</h2>
                <p className="mt-1 text-sm font-semibold text-slate-500">图片、欢迎标题、营销文案和客服邮箱。</p>
              </div>
              <button className="primary-button rounded-none" type="submit">
                <Save size={16} />
                保存设置
              </button>
            </div>

            <div className="mt-5 grid gap-5">
              <FieldBlock label="登录图片地址" description="可直接填写 public 下的路径，也可以使用下面的上传控件覆盖。">
                <input
                  className="input rounded-none"
                  name="loginHeroImageUrl"
                  placeholder="/login-hero-vibelearning.png"
                  defaultValue={settings.loginHeroImageUrl}
                  required
                />
              </FieldBlock>

              <FieldBlock
                label={
                  <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>重新上传登录图片</span>
                    <span className="text-xs font-black text-red-500">建议尺寸：1200 × 1800 px（竖版 2:3，至少 900 × 1350 px）</span>
                  </span>
                }
              >
                <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-sm font-bold text-slate-600 transition hover:border-[#0872b9] hover:bg-blue-50">
                  <ImageUp className="mb-2 text-[#0872b9]" size={26} />
                  <span>选择 PNG、JPG、WEBP 或 GIF 图片</span>
                  <input
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    name="loginHeroImageFile"
                    type="file"
                  />
                </label>
              </FieldBlock>

              <div className="grid gap-5 lg:grid-cols-2">
                <FieldBlock label="欢迎标题">
                  <input
                    className="input rounded-none"
                    name="loginWelcomeTitle"
                    defaultValue={settings.loginWelcomeTitle}
                    required
                  />
                </FieldBlock>

                <FieldBlock label="客服邮箱地址">
                  <input
                    className="input rounded-none"
                    name="customerServiceEmail"
                    type="email"
                    defaultValue={settings.customerServiceEmail}
                    required
                  />
                </FieldBlock>
              </div>

              <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
                <FieldBlock label="顶部营销图标">
                  <select className="input rounded-none" name="loginMarketingIcon" defaultValue={settings.loginMarketingIcon} required>
                    {marketingIconOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </FieldBlock>

                <FieldBlock label="顶部营销标题">
                  <input
                    className="input rounded-none"
                    name="loginMarketingTitle"
                    defaultValue={settings.loginMarketingTitle}
                    required
                  />
                </FieldBlock>
              </div>

              <FieldBlock label="顶部营销说明">
                <textarea
                  className="input min-h-28 rounded-none"
                  name="loginMarketingDescription"
                  defaultValue={settings.loginMarketingDescription}
                  required
                />
              </FieldBlock>
            </div>
          </section>
        </section>

      </form> : null}

      {homepageConfig ? (
        <AdminIndexHomepageSettings
          key={`${params?.homeSection ?? ""}:${JSON.stringify(homepageConfig[0])}`}
          config={homepageConfig[0]}
          regions={homepageConfig[1]}
          papers={listIndexPastExamGroups(homepageConfig[2])}
          projects={homepageConfig[3]}
          policyOptions={homepageConfig[4]}
          policyTaxonomy={homepageConfig[5]}
          communityMemberLabels={communityMemberLabels}
          initialSection={params?.homeSection}
        />
      ) : null}

      {activeTab === "agreements" ? <AdminAgreementSettings contents={{
        userAgreementContent: settings.userAgreementContent,
        privacyPolicyContent: settings.privacyPolicyContent,
        platformAgreementContent: settings.platformAgreementContent,
        faqContent: settings.faqContent
      }} entries={changelogs.map((entry) => ({
        id: entry.id, title: entry.title, badgeText: entry.badgeText, summary: entry.summary, content: entry.content,
        releaseDate: entry.releaseDate?.toISOString().slice(0, 10) ?? null, isPublished: entry.isPublished
      }))} /> : null}

      {activeTab === "admin" ? (
        <AdminSettingsSectionLayout sections={[
          { key: "admin-account", label: "管理员账号" },
          { key: "browser-tab", label: "浏览器标签页" },
          { key: "student-nav", label: "学生端导航" },
          { key: "course-major-icons", label: "课程专业图标" },
          { key: "learning-page", label: "学习页面" },
          { key: "learning-typography", label: "字体字号" },
          { key: "diamond-recharge", label: "钻石充值" },
          { key: "profile-page", label: "个人主页" },
          { key: "social-recommendations", label: "推荐关注" }
        ]} initialSection={resolveAdminSettingsSection(params?.notice, params?.error)}>
          <form action={updateAdminPassword} className="border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-black text-ink">管理员登录密码</h2>
                <p className="mt-1 text-sm font-semibold text-slate-500">修改后台管理员账号 admin 的登录密码，保存后下一次登录使用新密码。</p>
              </div>
              <button className="primary-button rounded-none" type="submit">
                <Save size={16} />
                修改密码
              </button>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-3">
              <FieldBlock label="当前密码">
                <input
                  aria-label="当前密码"
                  autoComplete="current-password"
                  className="input rounded-none"
                  name="currentPassword"
                  required
                  type="password"
                />
              </FieldBlock>
              <FieldBlock label="新密码" description="至少 8 位，不能与当前密码相同。">
                <input
                  aria-label="新密码"
                  autoComplete="new-password"
                  className="input rounded-none"
                  maxLength={72}
                  minLength={8}
                  name="newPassword"
                  required
                  type="password"
                />
              </FieldBlock>
              <FieldBlock label="确认新密码">
                <input
                  aria-label="确认新密码"
                  autoComplete="new-password"
                  className="input rounded-none"
                  maxLength={72}
                  minLength={8}
                  name="confirmPassword"
                  required
                  type="password"
                />
              </FieldBlock>
            </div>
          </form>
          <form action={updateBrowserTabSettings} className="border border-slate-200 bg-white p-5 shadow-sm" encType="multipart/form-data">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-black text-ink">浏览器标签页</h2>
                <p className="mt-1 text-sm font-semibold text-slate-500">自定义浏览器标签上的网站名称和图标，保存后全站生效。</p>
              </div>
              <button className="primary-button rounded-none" type="submit">
                <Save size={16} />
                保存标签页设置
              </button>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_220px]">
              <div className="grid content-start gap-5">
                <FieldBlock label="标签页文字" description="建议使用简短的网站名称；最多 60 个字符。">
                  <input
                    aria-label="标签页文字"
                    className="input rounded-none"
                    defaultValue={settings.browserTabTitle}
                    maxLength={60}
                    name="browserTabTitle"
                    required
                  />
                </FieldBlock>

                <FieldBlock label="上传标签页图标" description="支持 PNG 或 ICO，建议使用正方形图标（32 × 32 或 48 × 48），文件不超过 512KB。">
                  <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-sm font-bold text-slate-600 transition hover:border-teal hover:bg-teal/5">
                    <ImageUp className="mb-2 text-teal" size={24} />
                    <span>选择 PNG 或 ICO 图标</span>
                    <input
                      accept=".png,.ico,image/png,image/x-icon,image/vnd.microsoft.icon"
                      aria-label="上传标签页图标"
                      className="sr-only"
                      name="browserTabIconFile"
                      type="file"
                    />
                  </label>
                </FieldBlock>

                <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                  <input className="size-4 accent-teal" name="resetBrowserTabIcon" type="checkbox" value="true" />
                  恢复默认图标（没有选择新图标时生效）
                </label>
              </div>

              <FieldBlock label="标签页预览" description="当前图标会显示在浏览器标签页中。">
                <div className="flex min-h-36 items-center gap-3 border border-slate-200 bg-slate-50 p-4">
                  <img
                    alt="当前标签页图标预览"
                    className="size-8 shrink-0 object-contain"
                    height={32}
                    src={`/api/site-icon?v=${settings.browserTabIconUpdatedAt?.getTime() ?? "default"}`}
                    width={32}
                  />
                  <span className="min-w-0 truncate rounded-t-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 shadow-sm">
                    {settings.browserTabTitle}
                  </span>
                </div>
              </FieldBlock>
            </div>
          </form>
          <AdminStudentNavIcons
            iconUrls={{
              learn: settings.studentNavIconLearnKey ? `/api/student-nav-icons/learn?v=${encodeURIComponent(settings.studentNavIconLearnKey)}` : null,
              "course-center": settings.studentNavIconCourseCenterKey ? `/api/student-nav-icons/course-center?v=${encodeURIComponent(settings.studentNavIconCourseCenterKey)}` : null,
              "study-buddy": settings.studentNavIconStudyBuddyKey ? `/api/student-nav-icons/study-buddy?v=${encodeURIComponent(settings.studentNavIconStudyBuddyKey)}` : null,
              "buddy-circle": settings.studentNavIconBuddyCircleKey ? `/api/student-nav-icons/buddy-circle?v=${encodeURIComponent(settings.studentNavIconBuddyCircleKey)}` : null,
              profile: settings.studentNavIconProfileKey ? `/api/student-nav-icons/profile?v=${encodeURIComponent(settings.studentNavIconProfileKey)}` : null,
              more: settings.studentNavIconMoreKey ? `/api/student-nav-icons/more?v=${encodeURIComponent(settings.studentNavIconMoreKey)}` : null
            }}
          />
          <AdminMajorCourseIcons
            majors={majors.map((major) => ({
              id: major.id,
              name: major.name,
              status: major.status,
              iconUrl: major.courseCenterIconKey
                ? `/api/course-center/major-icons/${encodeURIComponent(major.id)}?v=${encodeURIComponent(major.courseCenterIconKey)}`
                : null
            }))}
          />
          <AdminLearningPathThemeSettings currentThemeKey={settings.learningPathTheme} />
          <AdminStudentLearningTypography
            currentFontFamily={settings.studentLearningFontFamily}
            currentFontSize={settings.studentLearningFontSize}
            action={updateStudentLearningTypographySettings}
          />
          <AdminRechargeQrUploadForm currentQrCodeUrl={settings.diamondRechargeQrCodeUrl} />
          <AdminProfileBackgroundUploadForm currentBackgroundImageUrl={settings.profileHomepageBackgroundImageUrl} />
          <AdminSocialFollowRecommendations
            majors={majors.map((major) => ({ id: major.id, name: major.name }))}
            regions={recommendationRegions}
            rules={socialRecommendationRules.map((rule) => ({
              targetUserId: rule.targetUserId,
              province: rule.province || "",
              studySystem: rule.studySystem || "",
              majorId: rule.majorId || ""
            }))}
            students={recommendationStudents.map((student) => ({
              id: student.id,
              username: student.username,
              nickname: student.studentProfile?.nickname || student.username,
              status: student.status
            }))}
          />
        </AdminSettingsSectionLayout>
      ) : null}

      {activeTab === "study-buddy" ? (
        <section className="border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-black text-ink">学习搭子首页</h2>
              <p className="mt-1 text-sm font-semibold text-slate-500">顶部动画、标题文字、标题效果分别保存，互不覆盖。</p>
            </div>
          </div>

          <div className="mt-5 grid gap-5">
            <form action={updateStudyBuddyHeroImageSettings} className="border-b border-slate-100 pb-5" encType="multipart/form-data">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-ink">顶部动画</h3>
                  <p className="mt-1 text-xs font-semibold text-slate-500">只保存首页左侧 WebP 动画图片。</p>
                </div>
                <button className="secondary-button rounded-none" type="submit">
                  <Save size={16} />
                  保存动画
                </button>
              </div>

              <div className="mt-4 grid gap-5 xl:grid-cols-[220px_1fr]">
                <FieldBlock label="当前顶部动画">
                  <div className="flex min-h-[150px] items-center justify-center border border-slate-200 bg-slate-50 px-4 py-5">
                    <img alt="" className="h-[110px] w-[160px] object-contain" src={settings.studyBuddyHeroImageUrl} />
                  </div>
                </FieldBlock>

                <div className="grid gap-5">
                  <FieldBlock label="顶部动画地址" description="可填写 public 路径或远程图片地址；上传 WebP 后会把图片数据保存到数据库。">
                    <input
                      className="input rounded-none"
                      name="studyBuddyHeroImageAddress"
                      placeholder="/ai-study/study-buddy-hero.webp"
                      defaultValue={settings.studyBuddyHeroImageUrl.startsWith("data:") ? "" : settings.studyBuddyHeroImageUrl}
                    />
                  </FieldBlock>

                  <FieldBlock label="上传顶部 WebP 动画" description="上传后保存为数据库字段，学生端刷新 /study-buddy 即可读取，不依赖容器共享目录。">
                    <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-sm font-bold text-slate-600 transition hover:border-[#0872b9] hover:bg-blue-50">
                      <ImageUp className="mb-2 text-[#0872b9]" size={24} />
                      <span>选择 WEBP 图片或动画</span>
                      <span className="mt-1 text-xs font-semibold text-slate-500">建议控制在 5MB 内，尺寸接近 320 × 220 px</span>
                      <input
                        accept="image/webp"
                        className="sr-only"
                        name="studyBuddyHeroImageFile"
                        type="file"
                      />
                    </label>
                  </FieldBlock>
                </div>
              </div>
            </form>

            <form action={updateStudyBuddyHeroTitleSettings} className="border-b border-slate-100 pb-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-ink">标题文字</h3>
                  <p className="mt-1 text-xs font-semibold text-slate-500">只保存学生端首页顶部标题文本。</p>
                </div>
                <button className="secondary-button rounded-none" type="submit">
                  <Save size={16} />
                  保存标题
                </button>
              </div>

              <div className="mt-4">
                <FieldBlock label="顶部标题" description="保存后学生端刷新 /study-buddy 即可读取最新标题。">
                  <input
                    className="input rounded-none"
                    name="studyBuddyHeroTitle"
                    defaultValue={settings.studyBuddyHeroTitle}
                    maxLength={40}
                    required
                  />
                </FieldBlock>
              </div>
            </form>

            <form action={updateStudyBuddyHeroEffectSettings}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-ink">标题效果</h3>
                  <p className="mt-1 text-xs font-semibold text-slate-500">只保存标题动效和打字速度。</p>
                </div>
                <button className="secondary-button rounded-none" type="submit">
                  <Save size={16} />
                  保存效果
                </button>
              </div>

              <div className="mt-4 grid gap-5 lg:grid-cols-[220px_220px_1fr]">
                <FieldBlock label="标题效果">
                  <select className="input rounded-none" name="studyBuddyHeroEffect" defaultValue={settings.studyBuddyHeroEffect} required>
                    {studyBuddyHeroEffectOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </FieldBlock>

                <FieldBlock label="打字速度">
                  <input
                    className="input rounded-none"
                    name="studyBuddyHeroTypeSpeedMs"
                    type="number"
                    min={40}
                    max={300}
                    step={5}
                    defaultValue={settings.studyBuddyHeroTypeSpeedMs}
                    required
                  />
                </FieldBlock>

                <div className="rounded border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold leading-5 text-slate-500">
                  打字速度只影响“打字机”，单位为毫秒 / 字，数值越小越快；其他效果使用固定轻量动画。保存后学生端刷新 /study-buddy 即可读取最新效果。
                </div>
              </div>
            </form>
          </div>
        </section>
      ) : null}

      {activeTab === "share-copy" ? (
        <ShareCopySettingsPanel
          activeContext={activeShareContext}
          styles={shareCopyStyles}
        />
      ) : null}

      {activeTab === "diamonds" ? <AdminDiamondRuleSettings rules={diamondRules} /> : null}

      {activeTab === "question-parser" ? (
        <section className="space-y-4 border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <h2 className="text-lg font-black text-ink">题库解析版本</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">管理试卷和答案 PDF 的解析能力版本。已保存版本作为后续测试和回退的基线。</p>
          </div>
          {parserVersions.map((version) => <div key={version.id} className="border border-slate-200 p-4">
            <div className="flex flex-wrap items-center gap-3"><h3 className="font-bold text-ink">{version.label}</h3><span className="rounded bg-teal/10 px-2 py-1 text-xs font-bold text-teal">{version.status}</span></div>
            <p className="mt-2 text-sm leading-6 text-slate-600">{version.id === "english" ? "题库导入时可选择英语 V1，解析 Part I–VI 并预览核对。" : version.id === "v1" ? "已保存独立代码、提示词和依赖环境，作为稳定基线。" : "独立调试环境，当前以 V1 为起点；调整不覆盖 V1。"}</p>
            <p className="mt-1 text-xs font-semibold text-slate-500">{version.available ? "解析服务可用" : "解析服务暂不可用"}{version.id === parserVersionRegistry.defaultVersion ? " · 导入默认版本" : ""}</p>
          </div>)}
          <p className="text-xs leading-5 text-slate-500">上传 PDF 时可选择版本，每个任务使用创建时选择的版本。调试版经确认后才保存为 V2。</p>
        </section>
      ) : null}
    </main>
  );
}

function ShareCopySettingsPanel({
  activeContext,
  styles
}: {
  activeContext: ShareCopyContext;
  styles: Array<{
    id: string;
    label: string;
    sortOrder: number;
    status: string;
    phrases: Array<{
      id: string;
      content: string;
      sortOrder: number;
      status: string;
    }>;
  }>;
}) {
  const contexts = Object.entries(shareCopyContextLabels) as Array<[ShareCopyContext, string]>;

  return (
    <section className="space-y-4">
      <div className="border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-ink">分享文案</h2>
            <p className="mt-1 text-sm font-semibold text-slate-500">按分享场景维护文案风格和语句。学生点击风格名时，会从该风格下的已发布语句中选择一句。</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {contexts.map(([context, label]) => (
            <Link
              key={context}
              className={cn(
                "min-h-10 rounded-full border px-4 py-2 text-sm font-black transition",
                activeContext === context ? "border-teal bg-teal/10 text-teal" : "border-slate-200 text-slate-600 hover:border-teal/40 hover:text-teal"
              )}
              href={`/sxjvbcontrol/settings?tab=share-copy&context=${context}`}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>

      <form action={createShareCopyStyle} className="grid gap-3 border border-slate-200 bg-white p-5 shadow-sm lg:grid-cols-[1fr_120px_140px_auto]">
        <input name="context" type="hidden" value={activeContext} />
        <FieldBlock label="新增风格名称">
          <input className="input rounded-none" name="label" placeholder="例如：高频考点" required />
        </FieldBlock>
        <FieldBlock label="排序">
          <input className="input rounded-none" name="sortOrder" type="number" defaultValue={0} />
        </FieldBlock>
        <FieldBlock label="状态">
          <select className="input rounded-none" name="status" defaultValue="published">
            <option value="published">已发布</option>
            <option value="draft">草稿</option>
            <option value="archived">归档</option>
          </select>
        </FieldBlock>
        <div className="flex items-end">
          <button className="primary-button rounded-none" type="submit">
            <Plus size={16} />
            新增风格
          </button>
        </div>
      </form>

      {styles.length === 0 ? (
        <div className="border border-dashed border-slate-300 bg-white p-10 text-center text-sm font-semibold text-slate-500">当前场景还没有分享文案风格。</div>
      ) : (
        <div className="space-y-4">
          {styles.map((style) => (
            <section key={style.id} className="border border-slate-200 bg-white p-5 shadow-sm">
              <form action={updateShareCopyStyle} className="grid gap-3 border-b border-slate-100 pb-4 lg:grid-cols-[1fr_120px_140px_auto_auto]">
                <input name="context" type="hidden" value={activeContext} />
                <input name="styleId" type="hidden" value={style.id} />
                <FieldBlock label="风格名称">
                  <input className="input rounded-none" name="label" defaultValue={style.label} required />
                </FieldBlock>
                <FieldBlock label="排序">
                  <input className="input rounded-none" name="sortOrder" type="number" defaultValue={style.sortOrder} />
                </FieldBlock>
                <FieldBlock label="状态">
                  <select className="input rounded-none" name="status" defaultValue={style.status}>
                    <option value="published">已发布</option>
                    <option value="draft">草稿</option>
                    <option value="archived">归档</option>
                  </select>
                </FieldBlock>
                <div className="flex items-end">
                  <button className="secondary-button rounded-none" type="submit">
                    <Save size={16} />
                    保存风格
                  </button>
                </div>
                <div className="flex items-end">
                  <button form={`delete-share-style-${style.id}`} className="secondary-button rounded-none border-red-100 text-red-600 hover:bg-red-50" type="submit">
                    <Trash2 size={16} />
                    删除
                  </button>
                </div>
              </form>

              <form id={`delete-share-style-${style.id}`} action={deleteShareCopyStyle} className="hidden">
                <input name="context" type="hidden" value={activeContext} />
                <input name="styleId" type="hidden" value={style.id} />
              </form>

              <div className="mt-4 space-y-3">
                {style.phrases.map((phrase) => (
                  <form key={phrase.id} action={updateShareCopyPhrase} className="grid gap-3 rounded border border-slate-200 bg-slate-50 p-3 lg:grid-cols-[1fr_120px_140px_auto_auto]">
                    <input name="context" type="hidden" value={activeContext} />
                    <input name="phraseId" type="hidden" value={phrase.id} />
                    <FieldBlock label="文案语句">
                      <textarea className="input min-h-20 rounded-none bg-white" name="content" defaultValue={phrase.content} required />
                    </FieldBlock>
                    <FieldBlock label="排序">
                      <input className="input rounded-none bg-white" name="sortOrder" type="number" defaultValue={phrase.sortOrder} />
                    </FieldBlock>
                    <FieldBlock label="状态">
                      <select className="input rounded-none bg-white" name="status" defaultValue={phrase.status}>
                        <option value="published">已发布</option>
                        <option value="draft">草稿</option>
                        <option value="archived">归档</option>
                      </select>
                    </FieldBlock>
                    <div className="flex items-end">
                      <button className="secondary-button rounded-none" type="submit">
                        <Save size={16} />
                        保存
                      </button>
                    </div>
                    <div className="flex items-end">
                      <button form={`delete-share-phrase-${phrase.id}`} className="secondary-button rounded-none border-red-100 text-red-600 hover:bg-red-50" type="submit">
                        <Trash2 size={16} />
                        删除
                      </button>
                    </div>
                  </form>
                ))}

                {style.phrases.map((phrase) => (
                  <form key={`delete-${phrase.id}`} id={`delete-share-phrase-${phrase.id}`} action={deleteShareCopyPhrase} className="hidden">
                    <input name="context" type="hidden" value={activeContext} />
                    <input name="phraseId" type="hidden" value={phrase.id} />
                  </form>
                ))}

                <form action={createShareCopyPhrase} className="grid gap-3 rounded border border-dashed border-slate-300 p-3 lg:grid-cols-[1fr_120px_140px_auto]">
                  <input name="context" type="hidden" value={activeContext} />
                  <input name="styleId" type="hidden" value={style.id} />
                  <FieldBlock label="新增文案语句">
                    <textarea className="input min-h-20 rounded-none" name="content" placeholder="输入这类风格下的一条可选文案" required />
                  </FieldBlock>
                  <FieldBlock label="排序">
                    <input className="input rounded-none" name="sortOrder" type="number" defaultValue={style.phrases.length * 10 + 10} />
                  </FieldBlock>
                  <FieldBlock label="状态">
                    <select className="input rounded-none" name="status" defaultValue="published">
                      <option value="published">已发布</option>
                      <option value="draft">草稿</option>
                      <option value="archived">归档</option>
                    </select>
                  </FieldBlock>
                  <div className="flex items-end">
                    <button className="primary-button rounded-none" type="submit">
                      <Plus size={16} />
                      新增文案
                    </button>
                  </div>
                </form>
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
