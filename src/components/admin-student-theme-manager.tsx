"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, Expand, ImageUp, Monitor, Plus, Search, Smartphone, X } from "lucide-react";
import { AdminStudentThemePreview, themePreviewPages, type ThemePreviewPage } from "@/components/admin-student-theme-preview";
import { AdminStudentThemeMedia } from "@/components/admin-student-theme-media";
import { cancelStudentThemeRelease, saveStudentTheme, uploadStudentThemeAsset } from "@/app/sxjvbcontrol/settings/student-theme-actions";
import { classicTheme, classicThemeConfig, classicThemeId, defaultThemePlan, formatThemeTime, getThemeReleaseStatus, themeAreas, type StudentThemeAssetKind, type StudentThemeBaseMedia, type StudentThemeConfig, type StudentThemeDraft, type StudentThemeReleaseView } from "@/lib/student-theme";
import type { StudentNavIconKey } from "@/lib/student-nav-icons";
import { cn } from "@/lib/utils";

const releaseLabels = { active: "使用中", scheduled: "已预约", ended: "已结束", cancelled: "已取消" };
const releaseColors = { active: "bg-green-100 text-green-800", scheduled: "bg-blue-100 text-blue-800", ended: "bg-slate-100 text-slate-600", cancelled: "bg-slate-100 text-slate-500" };
type EditorDraft = Pick<StudentThemeDraft, "id" | "name" | "description" | "config">;
type LibraryTab = "library" | "calendar" | "records";
const editorSections = [
  { key: "base", label: "基本信息" }, { key: "colors", label: "色彩与样式" },
  { key: "media", label: "素材与装饰" }, { key: "brand", label: "登录页与导航" }, { key: "greeting", label: "节日文案" },
  { key: "schedule", label: "生效设置" }
] as const;
const colorFields = [
  ["primary", "主色"], ["accent", "辅助色"], ["background", "页面背景"], ["surface", "卡片背景"]
] as const;
const button = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-700 hover:border-teal hover:text-teal disabled:opacity-50";
const primaryButton = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded bg-teal px-3 py-1.5 text-sm font-bold text-white hover:bg-teal/90 disabled:opacity-50";
const input = "w-full min-h-10 rounded border border-slate-300 bg-white px-3 py-2 text-sm text-ink focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/15";
const panel = "border border-slate-200 bg-white p-4 shadow-sm";

function localCalendarDate(value: Date | string) {
  return new Date(new Date(value).getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function ReleaseBadge({ status }: { status: keyof typeof releaseLabels }) {
  return <span className={cn("inline-flex whitespace-nowrap rounded px-2 py-1 text-xs font-bold", releaseColors[status])}>{releaseLabels[status]}</span>;
}

function ThemeCardStatus({ theme, releases, now }: { theme: StudentThemeDraft; releases: StudentThemeReleaseView[]; now: number }) {
  const active = releases.some((release) => getThemeReleaseStatus(release, now) === "active" && release.themeId === theme.id)
    || (theme.id === classicThemeId && !releases.some((release) => getThemeReleaseStatus(release, now) === "active"));
  const scheduled = releases.some((release) => release.themeId === theme.id && getThemeReleaseStatus(release, now) === "scheduled");
  if (active) return <ReleaseBadge status="active" />;
  if (scheduled) return <ReleaseBadge status="scheduled" />;
  return <span className="whitespace-nowrap rounded bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">{theme.updatedAt || theme.id === "new-year-2027" ? "草稿" : "未启用"}</span>;
}

function PreviewPanel({ config, classic, classicChallengeColor, baseMedia, onExpand }: { config: StudentThemeConfig; classic?: boolean; classicChallengeColor: string; baseMedia: StudentThemeBaseMedia; onExpand?: () => void }) {
  const [page, setPage] = useState<ThemePreviewPage>("learn");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  return <section className={cn(panel, "space-y-3")} aria-label="用户端预览">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="font-black text-ink">用户端预览</h3><p className="mt-1 text-xs text-slate-500">示例数据 · 仅管理员可见</p></div>
      {onExpand ? <button className={button} type="button" onClick={onExpand}><Expand size={14} /> 全屏预览</button> : null}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <select className={cn(input, "w-auto min-w-32")} aria-label="预览页面" value={page} onChange={(event) => setPage(event.target.value as ThemePreviewPage)}>
        {themePreviewPages.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
      </select>
      <div className="inline-flex overflow-hidden rounded border border-slate-300">
        <button type="button" onClick={() => setDevice("desktop")} className={cn("flex items-center gap-1 px-2 py-2 text-xs font-bold", device === "desktop" ? "bg-teal/10 text-teal" : "text-slate-500")}><Monitor size={14} /> 桌面端</button>
        <button type="button" onClick={() => setDevice("mobile")} className={cn("flex items-center gap-1 border-l border-slate-200 px-2 py-2 text-xs font-bold", device === "mobile" ? "bg-teal/10 text-teal" : "text-slate-500")}><Smartphone size={14} /> 手机端</button>
      </div>
    </div>
    <div className="rounded border border-slate-200 bg-slate-100 p-2">
      <AdminStudentThemePreview config={config} classic={classic} classicChallengeColor={classicChallengeColor} baseMedia={baseMedia} device={device} page={page} />
    </div>
    <div className="flex flex-wrap gap-2">
      {themePreviewPages.map(({ key, label }) => <button key={key} type="button" onClick={() => setPage(key)} className={cn("rounded px-2 py-1 text-xs font-semibold", page === key ? "bg-teal/10 text-teal" : "bg-slate-100 text-slate-600")}>{label}</button>)}
    </div>
    <p className="text-xs leading-5 text-slate-500">修改配置后实时更新此预览。只有发布的主题会应用到用户端。</p>
  </section>;
}

export function AdminStudentThemeManager({ themes, releases, classicChallengeColor, baseMedia }: { themes: StudentThemeDraft[]; releases: StudentThemeReleaseView[]; classicChallengeColor: string; baseMedia: StudentThemeBaseMedia }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(Date.now);
  const [tab, setTab] = useState<LibraryTab>("library");
  const [draft, setDraft] = useState<EditorDraft | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [message, setMessage] = useState<{ ok: boolean; message: string } | null>(null);
  const [preview, setPreview] = useState<{ name: string; config: StudentThemeConfig; classic?: boolean } | null>(null);
  const [switching, setSwitching] = useState(false);
  const [mode, setMode] = useState<"now" | "scheduled">("now");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [month, setMonth] = useState(() => localCalendarDate(new Date()).slice(0, 7));
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (preview && !dialog.current?.open) dialog.current?.showModal();
    else if (!preview && dialog.current?.open) dialog.current.close();
  }, [preview]);

  const activeRelease = releases.find((item) => getThemeReleaseStatus(item, now) === "active");
  const activeTheme = activeRelease ?? classicTheme;
  const upcoming = releases.filter((item) => getThemeReleaseStatus(item, now) === "scheduled").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const filteredThemes = themes.filter((theme) => {
    if (!`${theme.name} ${theme.description}`.toLowerCase().includes(query.trim().toLowerCase())) return false;
    const active = theme.id === (activeRelease?.themeId ?? classicThemeId);
    const scheduled = upcoming.some((item) => item.themeId === theme.id);
    return statusFilter === "all" || (statusFilter === "active" && active) || (statusFilter === "scheduled" && scheduled) || (statusFilter === "draft" && !active && !scheduled);
  });

  function edit(theme: StudentThemeDraft, copy = false) {
    setDraft({ ...theme, id: copy ? "" : theme.id, name: copy ? `${theme.name} 副本` : theme.name, config: { ...theme.config, areas: [...theme.config.areas], navIcons: { ...theme.config.navIcons } } });
    const plan = copy ? defaultThemePlan : theme.plan;
    setMode(plan.mode); setStartsAt(plan.startsAt); setEndsAt(plan.endsAt); setMessage(null); setSwitching(false);
  }
  function createTheme() { edit({ id: "", name: "新主题", description: "", config: classicThemeConfig, plan: defaultThemePlan, updatedAt: null }); }
  function updateConfig<K extends keyof StudentThemeConfig>(key: K, value: StudentThemeConfig[K]) {
    setDraft((current) => current ? { ...current, config: { ...current.config, [key]: value } } : current);
  }
  function updateDraft(patch: Partial<EditorDraft>) {
    setDraft((current) => current ? { ...current, ...patch } : current);
  }
  function submit(publish: boolean) {
    if (!draft) return;
    if (publish && !window.confirm(mode === "now" ? "确认立即启用该主题？若当前有节日主题，它将结束。" : "确认发布此定时主题？到设定时间将自动生效。")) return;
    startTransition(async () => {
      try {
        const result = await saveStudentTheme({ ...draft, plan: { mode, startsAt, endsAt } }, publish);
        setMessage(result);
        if (result.ok) {
          if (result.id) updateDraft({ id: result.id });
          if (publish) { setDraft(null); setTab("library"); }
          setNow(Date.now()); router.refresh();
        }
      } catch { setMessage({ ok: false, message: "操作失败，请重试。" }); }
    });
  }
  function cancel(release: StudentThemeReleaseView) {
    const active = getThemeReleaseStatus(release, now) === "active";
    if (!window.confirm(active ? "确认结束当前主题并恢复经典默认？未来的预约仍然保留。" : "确认取消这个主题预约？")) return;
    startTransition(async () => {
      try {
        const result = await cancelStudentThemeRelease(release.id);
        setMessage(result); setNow(Date.now()); router.refresh();
      } catch { setMessage({ ok: false, message: "操作失败，请重试。" }); }
    });
  }
  function upload(file?: File, kind: StudentThemeAssetKind = "background", iconKey?: StudentNavIconKey) {
    if (!file) return;
    const formData = new FormData(); formData.set("image", file);
    startTransition(async () => {
      try {
        const result = await uploadStudentThemeAsset(formData, kind);
        setMessage(result);
        if (result.ok && result.id) {
          const assetId = result.id;
          if (kind === "background") updateConfig("backgroundAssetId", assetId);
          else if (kind === "login") updateConfig("loginHero", assetId);
          else if (iconKey) setDraft((current) => current ? {
            ...current, config: { ...current.config, navIcons: { ...current.config.navIcons, [iconKey]: assetId } }
          } : current);
        }
      } catch { setMessage({ ok: false, message: "素材上传失败，请重试。" }); }
    });
  }
  function openPreview(name: string, config: StudentThemeConfig, classic = false) { setPreview({ name, config, classic }); }

  function releaseTable(items: StudentThemeReleaseView[]) {
    return <div className="overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-slate-50 text-slate-600"><tr>{["主题", "生效时间", "结束时间", "状态", "发布人", "操作"].map((item) => <th className="whitespace-nowrap px-3 py-2.5 font-bold" key={item}>{item}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((item) => {
            const status = getThemeReleaseStatus(item, now);
            return <tr key={item.id}>
              <td className="px-3 py-3 font-semibold">{item.name}</td>
              <td className="whitespace-nowrap px-3 py-3">{formatThemeTime(item.startsAt)}</td>
              <td className="whitespace-nowrap px-3 py-3">{formatThemeTime(item.endsAt)}</td>
              <td className="px-3 py-3"><ReleaseBadge status={status} />{item.cancelledAt ? <div className="mt-1 text-xs text-slate-500">{formatThemeTime(item.cancelledAt)}{item.cancelledBy ? ` · ${item.cancelledBy}` : ""}</div> : null}</td>
              <td className="px-3 py-3">{item.createdBy}</td>
              <td className="whitespace-nowrap px-3 py-3">
                <button className="font-bold text-teal" type="button" onClick={() => openPreview(item.name, item.config)}>预览</button>
                {status === "active" || status === "scheduled" ? <button disabled={pending} className="ml-3 font-bold text-red-600 disabled:opacity-50" type="button" onClick={() => cancel(item)}>{status === "active" ? "提前结束" : "取消预约"}</button> : null}
              </td>
            </tr>;
          })}
          {!items.length ? <tr><td className="py-6 text-center text-slate-500" colSpan={6}>暂无主题安排</td></tr> : null}
        </tbody>
      </table>
    </div>;
  }

  return <div className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        {draft ? <button className="mb-1 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-teal" type="button" disabled={pending} onClick={() => { setDraft(null); setMessage(null); }}><ArrowLeft size={16} /> 返回主题库</button> : null}
        <h2 className="text-lg font-black text-ink">{draft ? `编辑主题 · ${draft.name}` : "主题管理"}</h2>
        <p className="mt-1 text-sm text-slate-500">{draft ? "修改草稿后预览效果，确认后发布。" : "统一管理用户端主题、节日装饰及生效时间。"}</p>
      </div>
      {draft ? <div className="flex gap-2"><button type="button" className={button} disabled={pending} onClick={() => submit(false)}>保存草稿</button><button type="button" className={primaryButton} disabled={pending} onClick={() => submit(true)}>{pending ? "处理中…" : "发布主题"}</button></div>
        : <button className={primaryButton} type="button" onClick={createTheme}><Plus size={16} /> 创建主题</button>}
    </header>
    {message ? <div role="status" className={cn("border p-3 text-sm font-bold", message.ok ? "border-teal/20 bg-teal/10 text-teal" : "border-red-200 bg-red-50 text-red-700")}>{message.message}</div> : null}
    {draft ? <>
      <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 text-sm font-bold">
        {editorSections.map(({ key, label }) => <a className="rounded px-3 py-2 text-slate-600 hover:bg-teal/10 hover:text-teal" key={key} href={`#theme-editor-${key}`}>{label}</a>)}
      </nav>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(300px,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          <section className={panel} id="theme-editor-base">
            <h3 className="font-black text-ink">基本信息</h3>
            <label className="mt-3 block text-sm font-semibold">主题名称<input className={cn(input, "mt-1")} maxLength={60} value={draft.name} onChange={(event) => updateDraft({ name: event.target.value })} /></label>
            <label className="mt-3 block text-sm font-semibold">主题简介<input className={cn(input, "mt-1")} maxLength={200} value={draft.description} onChange={(event) => updateDraft({ description: event.target.value })} /></label>
          </section>
          <section className={panel} id="theme-editor-colors">
            <h3 className="font-black text-ink">色彩与样式</h3>
            <div className="mt-3 grid grid-cols-2 gap-3">{colorFields.map(([key, label]) => <label key={key} className="block text-sm font-semibold">
              {label}<span className="mt-1 flex min-h-10 items-center gap-2 rounded border border-slate-300 p-1.5"><input aria-label={label} type="color" className="h-7 w-9 cursor-pointer border-0" value={draft.config[key]} onChange={(event) => updateConfig(key, event.target.value.toUpperCase())} /><span className="text-xs font-mono">{draft.config[key]}</span></span>
            </label>)}</div>
            <p className="mt-3 text-xs text-slate-500">答题对错、锁定状态和考试界面使用现有颜色。</p>
          </section>
          <section className={panel} id="theme-editor-media">
            <h3 className="font-black text-ink">素材与装饰</h3>
            <label className="mt-3 block text-sm font-semibold">内置节日装饰<select className={cn(input, "mt-1")} value={draft.config.decoration} onChange={(event) => updateConfig("decoration", event.target.value as StudentThemeConfig["decoration"])}><option value="none">无</option><option value="fireworks">元旦烟花与星光</option><option value="spring">春节灯笼</option><option value="snow">冬日雪花</option></select></label>
            <label className="mt-3 flex items-center justify-between gap-3 text-sm font-semibold">动态特效<input type="checkbox" className="size-5 accent-teal" checked={draft.config.motion} onChange={(event) => updateConfig("motion", event.target.checked)} /></label>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="text-sm font-bold">背景素材（可选）</p><p className="mt-1 text-xs text-slate-500">支持 PNG、JPG、WebP，最大 5MB。</p>
              {draft.config.backgroundAssetId ? <img alt="主题背景素材" className="mt-2 max-h-36 w-full rounded border border-slate-200 object-contain" src={`/api/student-theme/assets/${draft.config.backgroundAssetId}`} /> : null}
              <div className="mt-2 flex gap-2"><label className={cn(button, pending && "pointer-events-none opacity-50")}><ImageUp size={15} /> {draft.config.backgroundAssetId ? "更换素材" : "上传素材"}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={pending} className="sr-only" onChange={(event) => { upload(event.target.files?.[0]); event.target.value = ""; }} /></label>
                {draft.config.backgroundAssetId ? <button type="button" className={button} disabled={pending} onClick={() => updateConfig("backgroundAssetId", null)}>移除</button> : null}</div>
            </div>
          </section>
          <div className={panel} id="theme-editor-brand">
            <AdminStudentThemeMedia
              config={draft.config}
              baseMedia={baseMedia}
              pending={pending}
              onLoginChange={(value) => updateConfig("loginHero", value)}
              onNavIconsChange={(value) => updateConfig("navIcons", value)}
              onUploadLogin={(file) => upload(file, "login")}
              onUploadIcon={(key, file) => upload(file, "nav-icon", key)}
            />
          </div>
          <section className={panel} id="theme-editor-greeting">
            <h3 className="font-black text-ink">节日文案</h3>
            <label className="mt-3 block text-sm font-semibold">欢迎语<input className={cn(input, "mt-1")} maxLength={80} value={draft.config.greetingTitle} onChange={(event) => updateConfig("greetingTitle", event.target.value)} /></label>
            <label className="mt-3 block text-sm font-semibold">祝福文案<input className={cn(input, "mt-1")} maxLength={150} value={draft.config.greetingSubtitle} onChange={(event) => updateConfig("greetingSubtitle", event.target.value)} /></label>
            <label className="mt-3 block text-sm font-semibold">年份或点缀文字<input className={cn(input, "mt-1")} maxLength={12} value={draft.config.yearMark} placeholder="如 2027" onChange={(event) => updateConfig("yearMark", event.target.value)} /></label>
          </section>
          <section className={panel} id="theme-editor-schedule">
            <h3 className="font-black text-ink">生效设置</h3>
            <p className="mt-2 text-sm font-semibold">生效范围</p>
            <div className="mt-2 grid gap-2">{themeAreas.map(({ key, label }) => <label key={key} className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-teal" checked={draft.config.areas.includes(key)} onChange={(event) => updateConfig("areas", event.target.checked ? [...draft.config.areas, key] : draft.config.areas.filter((area) => area !== key))} />{label}</label>)}</div>
            <div className="mt-4 flex gap-4 border-t border-slate-100 pt-3 text-sm font-semibold">
              <label className="flex gap-1.5"><input className="accent-teal" type="radio" checked={mode === "now"} onChange={() => setMode("now")} />立即启用</label>
              <label className="flex gap-1.5"><input className="accent-teal" type="radio" checked={mode === "scheduled"} onChange={() => setMode("scheduled")} />定时启用</label>
            </div>
            {mode === "scheduled" ? <label className="mt-3 block text-sm font-semibold">开始时间（北京时间）<input type="datetime-local" className={cn(input, "mt-1")} value={startsAt} onChange={(event) => setStartsAt(event.target.value)} /></label> : null}
            <label className="mt-3 block text-sm font-semibold">结束时间（选填，北京时间）<input type="datetime-local" className={cn(input, "mt-1")} value={endsAt} onChange={(event) => setEndsAt(event.target.value)} /></label>
            <p className="mt-3 rounded bg-slate-50 p-2 text-xs leading-5 text-slate-600">结束后自动恢复经典默认。结束时间留空则持续生效。重叠的主题安排无法发布。</p>
          </section>
          <div className="flex justify-end gap-2"><button type="button" className={button} disabled={pending} onClick={() => submit(false)}>保存草稿</button><button type="button" className={primaryButton} disabled={pending} onClick={() => submit(true)}>发布主题</button></div>
        </div>
        <div className="min-w-0 xl:sticky xl:top-4">
          <PreviewPanel config={draft.config} classicChallengeColor={classicChallengeColor} baseMedia={baseMedia} onExpand={() => openPreview(draft.name, draft.config)} />
        </div>
      </div>
    </> : <>
      <nav aria-label="主题管理导航" className="flex flex-wrap gap-1">
        {([["library", "主题库"], ["calendar", "主题日历"], ["records", "生效记录"]] as const).map(([key, label]) => <button type="button" key={key} onClick={() => setTab(key)} className={cn("rounded px-4 py-2 text-sm font-bold", tab === key ? "bg-teal/10 text-teal" : "text-slate-600 hover:bg-slate-100")}>{label}</button>)}
      </nav>
      {tab === "library" ? <>
        <section className={panel}>
          <h3 className="font-black text-ink">当前使用主题</h3>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <div className="w-full max-w-[330px] overflow-hidden rounded border border-slate-200"><AdminStudentThemePreview config={activeTheme.config} classic={!activeRelease} classicChallengeColor={classicChallengeColor} baseMedia={baseMedia} /></div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><h4 className="text-lg font-black">{activeTheme.name}</h4><ReleaseBadge status="active" /></div>
              <p className="mt-2 text-sm text-slate-600">{activeRelease ? `开始于 ${formatThemeTime(activeRelease.startsAt)}` : "长期生效 · 系统原始外观"}</p>
              <p className="mt-1 text-sm text-slate-500">{activeRelease?.endsAt ? `结束于 ${formatThemeTime(activeRelease.endsAt)}` : "无定时结束时间"}</p>
            </div>
            <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={() => openPreview(activeTheme.name, activeTheme.config, !activeRelease)}>预览当前主题</button><button type="button" className={primaryButton} onClick={() => setSwitching(!switching)}>切换主题</button>{activeRelease ? <button className={button} type="button" disabled={pending} onClick={() => cancel(activeRelease)}>恢复经典默认</button> : null}</div>
          </div>
          {switching ? <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3"><span className="text-sm font-semibold">选择主题：</span>{themes.filter((theme) => theme.id !== classicThemeId).map((theme) => <button key={theme.id} type="button" className={button} onClick={() => edit(theme)}>{theme.name}</button>)}</div> : null}
        </section>
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-black text-ink">主题库</h3>
            <div className="flex flex-wrap gap-2"><label className="flex items-center gap-2 rounded border border-slate-300 px-2"><Search size={16} className="text-slate-400" /><input className="min-h-9 w-36 bg-transparent text-sm outline-none" placeholder="搜索主题名称" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
              <select aria-label="主题状态" className={cn(input, "w-auto min-h-9")} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">全部状态</option><option value="active">使用中</option><option value="scheduled">已预约</option><option value="draft">草稿 / 未启用</option></select></div>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {filteredThemes.map((theme) => <article className="min-w-0 rounded border border-slate-200 p-2" key={theme.id}>
              <div className="overflow-hidden rounded border border-slate-100"><AdminStudentThemePreview config={theme.config} classic={theme.id === classicThemeId} classicChallengeColor={classicChallengeColor} baseMedia={baseMedia} /></div>
              <div className="mt-2 flex flex-wrap items-center gap-2"><h4 className="font-black text-ink">{theme.name}</h4><ThemeCardStatus theme={theme} releases={releases} now={now} /></div>
              <p className="mt-2 truncate text-xs text-slate-500" title={theme.description}>{theme.description || "自定义主题"}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button className={cn(button, "flex-1")} type="button" onClick={() => openPreview(theme.name, theme.config, theme.id === classicThemeId)}>预览</button>
                <button className={cn(button, "flex-1 border-teal/60 text-teal")} type="button" onClick={() => edit(theme, theme.id === classicThemeId)}>{theme.id === classicThemeId ? "复制" : "编辑"}</button>
                {theme.id !== classicThemeId ? <button className={button} title="复制主题" aria-label="复制主题" type="button" onClick={() => edit(theme, true)}><Copy size={15} /></button> : null}
              </div>
            </article>)}
          </div>
          {!filteredThemes.length ? <p className="py-10 text-center text-slate-500">没有匹配的主题</p> : null}
        </section>
        <section className={panel}><h3 className="mb-3 font-black text-ink">近期主题安排</h3>{releaseTable(upcoming)}</section>
      </> : null}
      {tab === "calendar" ? <section className={panel}>
        <div className="mb-4 flex items-center justify-between"><h3 className="font-black">主题日历（北京时间）</h3><div className="flex items-center gap-2"><button className={button} type="button" aria-label="上个月" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={15} /></button><strong>{month}</strong><button className={button} type="button" aria-label="下个月" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={15} /></button></div></div>
        <ThemeCalendar month={month} releases={releases} onPreview={(release) => openPreview(release.name, release.config)} />
        <h3 className="mb-3 mt-5 font-black">当前及未来安排</h3>{releaseTable([...(activeRelease ? [activeRelease] : []), ...upcoming])}
      </section> : null}
      {tab === "records" ? <section className={panel}><h3 className="mb-3 font-black">生效记录</h3>{releaseTable(releases)}</section> : null}
    </>}
    <dialog ref={dialog} onClose={() => setPreview(null)} className="m-auto max-h-[92vh] w-[min(95vw,1080px)] overflow-auto rounded-lg p-4 shadow-popover backdrop:bg-slate-950/60">
      {preview ? <div>
        <header className="mb-3 flex items-center justify-between gap-3"><h2 className="text-lg font-black">{preview.name} · 主题预览</h2><button className={button} type="button" aria-label="关闭预览" onClick={() => setPreview(null)}><X size={18} /></button></header>
        <PreviewPanel config={preview.config} classic={preview.classic} classicChallengeColor={classicChallengeColor} baseMedia={baseMedia} />
      </div> : null}
    </dialog>
  </div>;
}

function shiftMonth(month: string, delta: number) {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1 + delta, 1)).toISOString().slice(0, 7);
}

function ThemeCalendar({ month, releases, onPreview }: { month: string; releases: StudentThemeReleaseView[]; onPreview: (item: StudentThemeReleaseView) => void }) {
  const [year, value] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, value - 1, 1));
  const firstDay = (start.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, value, 0)).getUTCDate();
  return <div className="grid grid-cols-7 border-l border-t border-slate-200">
    {["一", "二", "三", "四", "五", "六", "日"].map((day) => <div className="border-b border-r border-slate-200 bg-slate-50 p-2 text-center text-xs font-bold" key={day}>{day}</div>)}
    {Array.from({ length: Math.ceil((firstDay + days) / 7) * 7 }, (_, index) => {
      const day = index - firstDay + 1;
      if (day < 1 || day > days) return <div className="min-h-20 border-b border-r border-slate-200 bg-slate-50" key={index} />;
      const localDate = `${month}-${String(day).padStart(2, "0")}`;
      const dayStart = new Date(localDate + "T00:00:00+08:00").getTime();
      const dayEnd = dayStart + 86_400_000;
      const overlapping = releases.filter((item) => {
        const begin = new Date(item.startsAt).getTime();
        const end = Math.min(item.endsAt ? new Date(item.endsAt).getTime() : Infinity, item.cancelledAt ? new Date(item.cancelledAt).getTime() : Infinity);
        return begin < end && begin < dayEnd && end > dayStart;
      });
      return <div className={cn("min-h-20 min-w-0 border-b border-r border-slate-200 p-1.5 sm:p-2", localDate === localCalendarDate(new Date()) && "bg-teal/5")} key={index}>
        <span className="text-xs font-bold">{day}</span>
        {overlapping.map((item) => <button className="mt-1 block w-full truncate rounded bg-teal/10 p-1 text-left text-xs font-bold text-teal" title={item.name} key={item.id} type="button" onClick={() => onPreview(item)}>{item.name}</button>)}
      </div>;
    })}
  </div>;
}
