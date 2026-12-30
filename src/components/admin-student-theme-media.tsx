"use client";

import { ImageUp } from "lucide-react";
import { studentNavIconSlots, type StudentNavIconKey } from "@/lib/student-nav-icons";
import {
  getThemeLoginHeroUrl, getThemeNavIconUrl, inheritedThemeNavIcons, newYearThemeNavIcons, themeLoginHeroOptions,
  type StudentThemeBaseMedia, type StudentThemeConfig
} from "@/lib/student-theme";
import { cn } from "@/lib/utils";

const buttonClass = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-teal hover:text-teal disabled:opacity-50";

export function AdminStudentThemeMedia({ config, baseMedia, pending, onLoginChange, onNavIconsChange, onUploadLogin, onUploadIcon }: {
  config: StudentThemeConfig;
  baseMedia: StudentThemeBaseMedia;
  pending: boolean;
  onLoginChange: (value: string) => void;
  onNavIconsChange: (value: StudentThemeConfig["navIcons"]) => void;
  onUploadLogin: (file: File) => void;
  onUploadIcon: (key: StudentNavIconKey, file: File) => void;
}) {
  const isCustomLogin = !themeLoginHeroOptions.some((option) => option.key === config.loginHero);
  const customLoginUrl = isCustomLogin ? getThemeLoginHeroUrl(config) : null;

  return <section className="space-y-5">
    <div>
      <h3 className="font-black text-ink">登录页与注册页图片</h3>
      <p className="mt-1 text-xs leading-5 text-slate-500">为当前主题选择独立插图。主题结束后恢复系统原来的登录与注册图片。</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {themeLoginHeroOptions.map((option) => {
          const url = getThemeLoginHeroUrl({ ...config, loginHero: option.key }) ?? baseMedia.loginHeroUrl;
          const selected = config.loginHero === option.key;
          return <button key={option.key} type="button" disabled={pending} aria-pressed={selected}
            className={cn("min-w-0 overflow-hidden rounded border p-1 text-left transition hover:border-teal disabled:opacity-50", selected ? "border-teal bg-teal/5 ring-1 ring-teal" : "border-slate-200")}
            onClick={() => onLoginChange(option.key)}>
            <img className="aspect-[3/4] w-full rounded-sm bg-slate-50 object-cover" alt={option.label} src={url} />
            <span className={cn("mt-1.5 block min-h-8 px-1 text-xs font-bold leading-4", selected ? "text-teal" : "text-slate-600")}>{option.label}</span>
          </button>;
        })}
      </div>
      {customLoginUrl ? <div className="mt-3 flex items-center gap-3 rounded border border-teal/40 bg-teal/5 p-2">
        <img src={customLoginUrl} alt="已上传主题登录图片" className="h-20 w-16 rounded object-cover" />
        <div className="min-w-0 flex-1 text-xs"><p className="font-bold text-teal">已选择自定义图片</p><p className="mt-1 text-slate-500">保存草稿或发布后保留本次上传。</p></div>
      </div> : null}
      <label className={cn(buttonClass, "mt-3 cursor-pointer", pending && "pointer-events-none opacity-50")}>
        <ImageUp size={15} /> 上传独立登录图片
        <input aria-label="上传主题登录图片" className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" disabled={pending}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) onUploadLogin(file);
            event.currentTarget.value = "";
          }} />
      </label>
      <p className="mt-1 text-xs text-slate-500">推荐竖版 3:4，支持 PNG、JPG、WebP，最大 5MB。</p>
    </div>

    <div className="border-t border-slate-200 pt-4">
      <h3 className="font-black text-ink">左侧导航图标</h3>
      <p className="mt-1 text-xs leading-5 text-slate-500">可整套选择元旦红金图标，也可为各入口独立选择或上传。主题结束后恢复原有图标。</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={buttonClass} disabled={pending} onClick={() => onNavIconsChange({ ...newYearThemeNavIcons })}>套用整套红金图标</button>
        <button type="button" className={buttonClass} disabled={pending} onClick={() => onNavIconsChange({ ...inheritedThemeNavIcons })}>全部跟随原图标</button>
      </div>
      <div className="mt-3 divide-y divide-slate-100 rounded border border-slate-200">
        {studentNavIconSlots.map((slot) => {
          const reference = config.navIcons[slot.key];
          const themedUrl = getThemeNavIconUrl(config, slot.key);
          const url = themedUrl ?? baseMedia.navIconUrls[slot.key];
          const custom = reference !== "inherit" && reference !== "new-year";
          return <div key={slot.key} className="flex flex-wrap items-center gap-2 p-2.5">
            <div className="grid size-11 shrink-0 place-items-center rounded border border-slate-200 bg-white">
              {url ? <img alt={`${slot.label}图标`} src={url} className="size-8 object-contain" /> : <span className="text-center text-[10px] leading-3 text-slate-400">默认<br />图标</span>}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black text-ink">{slot.label}</p>
              <select aria-label={`${slot.label}图标来源`} value={reference} disabled={pending} className="mt-1 w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-ink"
                onChange={(event) => onNavIconsChange({ ...config.navIcons, [slot.key]: event.target.value })}>
                <option value="inherit">跟随原图标</option>
                <option value="new-year">元旦红金图标</option>
                {custom ? <option value={reference}>已上传图标</option> : null}
              </select>
            </div>
            <label className={cn(buttonClass, "cursor-pointer", pending && "pointer-events-none opacity-50")}>
              <ImageUp size={13} /> 上传
              <input aria-label={`上传${slot.label}主题图标`} className="sr-only" type="file" accept="image/png,image/webp" disabled={pending}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) onUploadIcon(slot.key, file);
                  event.currentTarget.value = "";
                }} />
            </label>
          </div>;
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">支持 PNG、WebP，单个最大 512KB，自动规范为 128 × 128 并保留透明背景。</p>
    </div>
  </section>;
}
