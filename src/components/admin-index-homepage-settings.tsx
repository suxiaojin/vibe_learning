"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { saveIndexHomepageSection } from "@/app/sxjvbcontrol/settings/index-homepage-actions";
import { savePolicyOption } from "@/app/sxjvbcontrol/settings/policy-option-actions";
import type { listIndexPastExamGroups } from "@/app/_homepage/homepage-past-exam-data";
import { AdminSettingsSectionLayout } from "@/components/admin-settings-section-layout";
import { AdminIndexCommunityMembers } from "@/components/admin-index-community-members";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { getIndexFeaturedPaperIds, indexCourseSlots, indexImageUrl, indexNavItems, indexSections, type IndexConfig, type IndexImage, type IndexSection } from "@/lib/index-homepage-config";
import type { IndexCourseRegions, listIndexBuddyProjects } from "@/lib/index-homepage";
import { learningPathThemes } from "@/lib/learning-path-theme";
import { policyAdminPath, policyOptionKinds, policyProvinces } from "@/lib/policy-article-config";
import type { listPolicyFeatureOptions, listPolicyOptions } from "@/lib/policy-articles";

const imageAccept = "image/png,image/jpeg,image/webp";

function Panel({ section, description, heading, subtitle, children }: {
  section: IndexSection;
  description?: string;
  heading?: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  const title = indexSections.find(({ key }) => key === section)?.label;
  return (
    <form action={saveIndexHomepageSection} className="border border-slate-200 bg-white p-5 shadow-sm">
      <input name="section" value={section} type="hidden" />
      <h3 className="text-lg font-black text-ink">{title}</h3>
      {description ? <p className="mt-1 text-sm text-slate-600">{description}</p> : null}
      <div className="mt-5 space-y-4">
        {heading !== undefined ? <TextField name="title" label="栏目标题" value={heading} required /> : null}
        {subtitle !== undefined ? <TextField name="subtitle" label="副标题（留空不显示）" value={subtitle} maxLength={240} /> : null}
        {children}
      </div>
      <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
        <button type="submit" className="primary-button rounded-none"><Save size={16} />保存{title}</button>
      </div>
    </form>
  );
}

function TextField({ name, label, value, required, type = "text", maxLength = 80 }: {
  name: string; label: string; value: string; required?: boolean; type?: string; maxLength?: number;
}) {
  return <label className="grid gap-1 text-sm font-semibold text-slate-700">
    {label}
    <input className="input rounded-none" name={name} defaultValue={value} required={required} type={type} maxLength={maxLength} />
  </label>;
}

function ThemeField({ value }: { value: string }) {
  return <label className="grid gap-1 text-sm font-semibold text-slate-700">
    区域颜色
    <select name="theme" className="input rounded-none" defaultValue={value}>
      <option value="original">首页原有深绿</option>
      {learningPathThemes.map(({ key, name, strong }) => <option key={key} value={key}>{name}（{strong}）</option>)}
    </select>
  </label>;
}

function HeaderFields({ config }: { config: IndexConfig["header"] }) {
  return <div className="grid gap-4 xl:grid-cols-2">
    <ThemeField value={config.theme} />
    <TextField name="brand" label="站点名称" value={config.brand} required />
    <div className="min-w-0 space-y-4">
      <TextField name="browserTitle" label="首页浏览器标签页标题" value={config.browserTitle} required />
      <div>
        <label className="grid gap-1 text-sm font-semibold text-slate-700">
          首页描述（content）
          <textarea name="metaDescription" className="input rounded-none" rows={3} maxLength={240}
            defaultValue={config.metaDescription} aria-describedby="index-meta-description-help" />
        </label>
        <p id="index-meta-description-help" className="mt-1 text-xs text-slate-500">对应首页的 meta description，留空恢复默认描述。</p>
      </div>
    </div>
    <div className="self-start space-y-2 border border-slate-200 p-3">
      <input name="logo" type="hidden" value={config.logo} />
      {config.logo ? <img src={indexImageUrl(config.logo)} alt="当前页眉站点图标" className="size-12 object-contain" /> : <p className="text-sm text-slate-500">当前使用默认站点图标</p>}
      <label className="grid gap-1 text-sm font-semibold text-slate-700">上传页眉站点图标
        <input className="input rounded-none" type="file" name="logoFile" accept={imageAccept} />
      </label>
      <p className="text-xs text-slate-500">支持 PNG、JPG、WebP，单张最大 5MB。</p>
      {config.logo ? <label className="flex items-center gap-2 text-sm"><input name="resetLogo" type="checkbox" />恢复默认图标</label> : null}
    </div>
    {indexNavItems.map(({ id, label }, index) => (
      <TextField key={id} name="nav" label={`导航 · ${label}`} value={config.nav[index]} required />
    ))}
    <TextField name="login" label="登录按钮" value={config.login} required />
    <TextField name="register" label="注册按钮" value={config.register} required />
  </div>;
}

function CarouselFields({ config, keepOne = false, showImageDescriptions = true }: { config: { seconds: number; images: IndexImage[] }; keepOne?: boolean; showImageDescriptions?: boolean }) {
  const [images, setImages] = useState(config.images.map((image, id) => ({ ...image, id })));
  const nextId = useRef(config.images.length);

  function addImage() {
    const id = nextId.current++;
    setImages((current) => [...current, { id, slot: "", alt: "" }]);
  }

  return (
    <>
      <label className="mb-4 grid max-w-56 gap-1 text-sm font-semibold text-slate-700">
        轮播间隔（秒）
        <input className="input rounded-none" type="number" name="seconds" min="1" max="300" step="any" defaultValue={config.seconds} required />
      </label>
      <div className="space-y-3">
        {images.map(({ id, slot, alt }, index) => (
          <div className="grid gap-4 border border-slate-200 p-3 lg:grid-cols-[136px_minmax(0,1fr)_auto]" key={id}>
            <input name="mediaRow" type="hidden" value={id} />
            <input name={`slot-${id}`} type="hidden" value={slot} />
            <div className="grid min-h-20 place-items-center overflow-hidden bg-slate-50 text-xs font-semibold text-slate-500">
              {slot ? <img src={indexImageUrl(slot)} alt={`图片 ${index + 1} 预览`} className="h-20 w-full object-contain" /> : <span>待上传</span>}
            </div>
            <div className="space-y-2">
              {showImageDescriptions ? <TextField name={`alt-${id}`} label={`图片 ${index + 1} 说明`} value={alt} maxLength={120} /> : null}
              <label className="grid gap-1 text-sm font-semibold text-slate-700">
                {slot ? "替换图片" : "选择图片"}
                <input className="input rounded-none" type="file" name={`file-${id}`} accept={imageAccept} required={!slot} />
              </label>
            </div>
            <button type="button" aria-label={`移除图片 ${index + 1}`} disabled={keepOne && images.length === 1}
              className="secondary-button self-start rounded-none disabled:opacity-40" onClick={() => setImages((current) => current.filter((entry) => entry.id !== id))}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
      <button className="secondary-button mt-3 rounded-none" type="button" onClick={addImage}><Plus size={16} />增加图片</button>
    </>
  );
}

function CourseIconFields({ index, iconSlot }: { index: number; iconSlot?: string }) {
  const [previewUrl, setPreviewUrl] = useState("");
  const [useDefault, setUseDefault] = useState(false);
  const savedUrl = indexImageUrl(iconSlot ?? "");
  const displayedUrl = previewUrl || (useDefault ? "" : savedUrl);

  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  return (
    <div className="flex items-start gap-3 lg:col-span-2">
      {displayedUrl ? <img src={displayedUrl} alt="课程图标预览" className="size-14 shrink-0 border border-slate-200 bg-slate-50 p-1 object-contain" /> : null}
      <div className="min-w-0 flex-1 space-y-2">
        <label className="grid gap-1 text-sm font-semibold text-slate-700">
          上传课程图标
          <input className="input rounded-none" type="file" name={`courseIcon-${index}`} accept={imageAccept} onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            setPreviewUrl(file ? URL.createObjectURL(file) : "");
          }} />
        </label>
        <p className="text-xs text-slate-500">支持 PNG、JPG、WebP，单张最大 5MB。建议使用方形透明底图片。</p>
        {savedUrl ? (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input name={`resetCourseIcon-${index}`} type="checkbox" checked={useDefault} disabled={Boolean(previewUrl)}
              onChange={(event) => setUseDefault(event.currentTarget.checked)} />
            恢复默认图标
          </label>
        ) : null}
      </div>
    </div>
  );
}

function CourseFields({ regions, cards }: { regions: IndexCourseRegions; cards: IndexConfig["courses"]["cards"] }) {
  const saved = new Map(cards.map((course) => [course.slot, course]));
  const [choices, setChoices] = useState(Array.from({ length: indexCourseSlots }, (_, index) => {
    const course = saved.get(index)?.key ?? "";
    return { region: course.split(":")[0], course };
  }));
  return <div className="space-y-3">
    {choices.map(({ region, course }, index) => {
      const options = regions.find(({ id }) => id === region)?.courses ?? [];
      const savedCard = saved.get(index);
      return (
        <fieldset key={index} className="grid gap-3 border border-slate-200 p-3 lg:grid-cols-2">
          <legend className="px-1 text-sm font-semibold text-slate-700">课程卡片 {index + 1}</legend>
          <input type="hidden" name="courseRow" value={index} />
          <label className="grid gap-1 text-sm font-semibold text-slate-700">
            区域与学制
            <select className="input rounded-none" value={region} onChange={(event) => {
              const next = event.target.value;
              setChoices((current) => current.map((item, position) => position === index ? { region: next, course: "" } : item));
            }}>
              <option value="">选择区域与学制</option>
              {regions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold text-slate-700">
            课程
            <select aria-label="课程" className="input rounded-none" name={`course-${index}`} value={course} disabled={!options.length} onChange={(event) => {
              const next = event.target.value;
              setChoices((current) => current.map((item, position) => position === index ? { ...item, course: next } : item));
            }}>
              <option value="">选择课程</option>
              {options.map(({ key, name, kind }) => <option key={key} value={key}>{kind} · {name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold text-slate-700 lg:col-span-2">
            课程简介
            <textarea name={`description-${index}`} className="input rounded-none" rows={2} maxLength={240} defaultValue={savedCard?.description ?? ""} />
          </label>
          {course ? <CourseIconFields key={course} index={index} iconSlot={savedCard?.key === course ? savedCard.iconSlot : undefined} /> : null}
        </fieldset>
      );
    })}
  </div>;
}

type ChoiceGroup = { label: string; items: { key: string; label: string }[] };

function CheckGroups({ name, groups, selected }: { name: string; groups: ChoiceGroup[]; selected: string[] }) {
  const selectedIds = new Set(selected);
  return <div className="grid gap-3 xl:grid-cols-2">
    {groups.map(({ label, items }) => (
      <fieldset className="min-w-0 border border-slate-200 p-3" key={label}>
        <legend className="px-1 text-sm font-bold text-ink">{label}</legend>
        {items.length ? <div className="max-h-80 space-y-1 overflow-y-auto">
          {items.map((item) => <label className="flex items-start gap-2 rounded px-2 py-1 text-sm hover:bg-slate-50" key={item.key}>
            <input className="mt-1 shrink-0 accent-teal" type="checkbox" name={name} value={item.key} defaultChecked={selectedIds.has(item.key)} />
            <span className="break-words">{item.label}</span>
          </label>)}
        </div> : <p className="text-sm text-slate-500">暂无可选内容</p>}
      </fieldset>
    ))}
  </div>;
}

function PaperFields({ groups, config }: {
  groups: ReturnType<typeof listIndexPastExamGroups>;
  config: IndexConfig["papers"];
}) {
  const selectedIds = new Set(getIndexFeaturedPaperIds(config, groups));
  if (!groups.length) return <p className="text-sm text-slate-500">暂无可选题库</p>;

  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {groups.map(({ id, name, courses }) => (
        <fieldset className="min-w-0 border border-slate-200 p-3" key={id}>
          <legend className="px-1 text-sm font-bold text-ink">{name}</legend>
          <div className="max-h-80 space-y-3 overflow-y-auto">
            {courses.map(({ key, kind, name: courseName, papers }) => (
              <fieldset className="min-w-0 border-t border-slate-200" key={key}>
                <legend className="pr-2 text-sm font-semibold text-slate-700">{kind} · {courseName}</legend>
                {papers.map(({ id: paperId, title, year, diamondPrice }) => (
                  <label className="flex items-start gap-2 rounded px-2 py-1 text-sm hover:bg-slate-50" key={paperId}>
                    <input className="mt-1 shrink-0 accent-teal" type="checkbox" name="papers" value={paperId} defaultChecked={selectedIds.has(paperId)} />
                    <span className="break-words">{title}{year != null ? `（${year} 年）` : ""} <span className="font-semibold text-teal">{diamondPrice} 钻石</span></span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

function FooterFields({ config }: { config: IndexConfig["footer"] }) {
  return <div className="grid gap-4 xl:grid-cols-2">
    <ThemeField value={config.theme} />
    <TextField name="brand" label="站点名称" value={config.brand} />
    <TextField name="description" label="站点简介" value={config.description} maxLength={240} />
    <TextField name="contactTitle" label="联系栏标题" value={config.contactTitle} />
    <TextField name="emailLabel" label="邮箱标签" value={config.emailLabel} />
    <TextField name="email" label="客服邮箱" value={config.email} type="email" maxLength={160} />
    <TextField name="phone" label="微信和电话" value={config.phone} type="tel" maxLength={40} />
    <input name="wechatTitle" type="hidden" value={config.wechatTitle} />
    <TextField name="bottomBrand" label="底部站点名称" value={config.bottomBrand} />
    <TextField name="icp" label="ICP备案文字" value={config.icp} />
    <TextField name="icpUrl" label="ICP备案链接" value={config.icpUrl} type="url" maxLength={500} />
    <div className="space-y-2 border border-slate-200 p-3">
      <input name="wechatImage" type="hidden" value={config.wechatImage} />
      {config.wechatImage ? <img src={indexImageUrl(config.wechatImage)} alt="当前客服微信二维码" className="size-24 object-contain" /> : null}
      <label className="grid gap-1 text-sm font-semibold text-slate-700">微信二维码（悬停在电话上显示）
        <select className="input rounded-none" name="wechatMode" defaultValue="keep">
          <option value="keep">保留当前二维码</option><option value="default">使用原有二维码</option><option value="none">隐藏二维码</option>
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold text-slate-700">上传新二维码
        <input className="input rounded-none" type="file" name="wechatFile" accept={imageAccept} />
      </label>
    </div>
    <div className="space-y-2 border border-slate-200 p-3">
      <input name="logo" type="hidden" value={config.logo} />
      {config.logo ? <img src={indexImageUrl(config.logo)} alt="当前页脚图标" className="size-12 object-contain" /> : null}
      <label className="flex items-center gap-2 text-sm"><input name="showLogo" type="checkbox" defaultChecked={config.showLogo} />显示站点图标</label>
      <label className="grid gap-1 text-sm font-semibold text-slate-700">上传自定义站点图标
        <input className="input rounded-none" type="file" name="logoFile" accept={imageAccept} />
      </label>
      {config.logo ? <label className="flex items-center gap-2 text-sm"><input name="resetLogo" type="checkbox" />恢复原有图标</label> : null}
    </div>
  </div>;
}

function PolicyOptionSettings({ options }: { options: Awaited<ReturnType<typeof listPolicyOptions>> }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {Object.entries(policyOptionKinds).map(([kind, title]) => (
        <section key={kind} aria-labelledby={`policy-options-${kind}`} className="min-w-0 space-y-3 border border-slate-200 bg-white p-4 shadow-sm">
          <h3 id={`policy-options-${kind}`} className="text-sm font-bold text-ink">{title}设置</h3>
          {options.filter((option) => option.kind === kind).map(({ id, label }) => (
            <form key={`${id}:${label}`} id={`policy-option-${id}`} action={savePolicyOption.bind(null, kind, id, "rename")} className="flex flex-wrap items-center gap-2">
              <input name="label" aria-label={`修改 ${label}`} defaultValue={label} maxLength={60} required className="input min-w-32 flex-1 rounded-none" />
              <button type="submit" name="mode" value="rename" className="secondary-button rounded-none">保存</button>
              <ConfirmSubmitButton form={`policy-option-${id}`} formAction={savePolicyOption.bind(null, kind, id, "remove")} value="remove" formNoValidate className="secondary-button rounded-none"
                message={`确定删除「${label}」？已有文章会保留这个标签。`}>删除</ConfirmSubmitButton>
            </form>
          ))}
          <form action={savePolicyOption.bind(null, kind, null, "add")} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            {kind === "region" ? <select name="provinceCode" aria-label="所属省份" required defaultValue="" className="input rounded-none">
              <option value="" disabled>选择省份</option>
              {policyProvinces.map(({ code, label }) => <option value={code} key={code}>{label}</option>)}
            </select> : null}
            <input name="label" aria-label={`新增${title}名称`} placeholder="输入名称" maxLength={60} required className="input min-w-32 flex-1 rounded-none" />
            <button type="submit" name="mode" value="add" className="secondary-button rounded-none">新增</button>
          </form>
        </section>
      ))}
    </div>
  );
}

export function AdminIndexHomepageSettings({ config, regions, papers, projects, policyOptions, policyTaxonomy, communityMemberLabels, initialSection }: {
  config: IndexConfig;
  regions: IndexCourseRegions;
  papers: ReturnType<typeof listIndexPastExamGroups>;
  projects: Awaited<ReturnType<typeof listIndexBuddyProjects>>;
  policyOptions: Awaited<ReturnType<typeof listPolicyFeatureOptions>>;
  policyTaxonomy: Awaited<ReturnType<typeof listPolicyOptions>>;
  communityMemberLabels: { id: string; nickname: string }[];
  initialSection?: string;
}) {
  return (
    <AdminSettingsSectionLayout title="首页配置" sections={[...indexSections]} initialSection={initialSection}>
      <Panel section="header" description="设置页眉图标、首页标题与描述、顶部颜色和导航文字，颜色取自闯关配色。"><HeaderFields config={config.header} /></Panel>
      <Panel section="hero" description="按列表顺序展示首页轮播图片。图片支持 PNG、JPG、WebP，单张最大 5MB。"><CarouselFields config={config.hero} keepOne /></Panel>
      <Panel section="courses" heading={config.courses.title} subtitle={config.courses.subtitle} description="最多展示五张卡片。空位显示占位，选中的课程按卡片顺序展示。">
        <CourseFields regions={regions} cards={config.courses.cards} />
      </Panel>
      <Panel section="papers" heading={config.papers.title} subtitle={config.papers.subtitle} description="按课程勾选首页默认展示的题库，同一课程可勾选多套。公共课在左列，专业课在右列。">
        <PaperFields groups={papers} config={config.papers} />
      </Panel>
      <Panel section="buddy" heading={config.buddy.title} subtitle={config.buddy.subtitle} description="勾选首页展示的公开 PDF 项目。">
        <CheckGroups name="buddy" selected={config.buddy.projectKeys} groups={["官方项目", "AI项目"].map((group) => ({
          label: group, items: projects.filter((project) => project.group === group).map(({ key, title }) => ({ key, label: title }))
        }))} />
      </Panel>
      <Panel section="community" heading={config.community.title} subtitle={config.community.subtitle} description="上传社区截图。超过三张图片时自动轮播，留空时展示占位。">
        <CarouselFields config={config.community} showImageDescriptions={false} />
        <TextField name="membersTitle" label="推荐用户区域标题" value={config.community.membersTitle} required />
        <AdminIndexCommunityMembers labels={communityMemberLabels} members={config.community.members} />
      </Panel>
      <div className="space-y-4">
        <Panel section="policies" heading={config.policies.title} subtitle={config.policies.subtitle}>
          <label className="grid gap-1 text-sm font-semibold text-slate-700">
            首页重点推荐
            <select className="input rounded-none" name="featuredArticleId" defaultValue={
              policyOptions.some(({ articleId }) => articleId === config.policies.featuredArticleId)
                ? config.policies.featuredArticleId : ""
            }>
              <option value="">自动推荐最新发布</option>
              {policyOptions.map(({ articleId, title, regionOption, examYear }) => (
                <option key={articleId} value={articleId}>{regionOption.label} · {examYear} · {title}</option>
              ))}
            </select>
          </label>
          <Link href={policyAdminPath} className="inline-block text-sm font-semibold text-teal hover:underline">管理政策资讯文章</Link>
        </Panel>
        <PolicyOptionSettings options={policyTaxonomy} />
      </div>
      <Panel section="footer" description="编辑页脚文字、图片及备案链接，留空的项目可隐藏。"><FooterFields config={config.footer} /></Panel>
    </AdminSettingsSectionLayout>
  );
}
