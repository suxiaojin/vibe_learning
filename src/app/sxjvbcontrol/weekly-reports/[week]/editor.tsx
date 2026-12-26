"use client";

import { useActionState, useState } from "react";
import { CalendarClock, Eye, Save, Send } from "lucide-react";
import { weeklyImages, weeklyMediaPath, type WeeklyConfig, type WeeklyImage } from "@/lib/weekly-config";
import { saveWeeklyIssue } from "../actions";

const captions = { title: "主题标题", opening: "开场语", closing: "结束语" } as const;

export function WeeklyEditor({ week, version, config, earliest, scheduled, published, canPublish }: {
  week: string;
  version: string | null;
  config: WeeklyConfig;
  earliest: string;
  scheduled: string;
  published: boolean;
  canPublish: boolean;
}) {
  const [values, setValues] = useState(config);
  const [schedule, setSchedule] = useState(scheduled);
  const [error, action, pending] = useActionState(saveWeeklyIssue.bind(null, week, version), "");

  return (
    <form action={action} className="space-y-5">
      <section className="space-y-4 border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-ink">主题与文案</h2>
        <div className="grid gap-4 xl:grid-cols-[1fr_2fr_2fr]">
          {(Object.keys(captions) as (keyof typeof captions)[]).map(name => {
            const limit = name === "title" ? 8 : 28;
            return (
              <label key={name}>
                <span className="label">{captions[name]} <span className="text-xs text-slate-500">{values[name].length} / {limit}</span></span>
                <input className="input rounded-none" required minLength={name === "title" ? 2 : 1} maxLength={limit} name={name}
                  value={values[name]} onChange={event => setValues({ ...values, [name]: event.target.value })} />
              </label>
            );
          })}
        </div>
      </section>

      <section className="space-y-4 border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-bold text-ink">场景插画与分享海报</h2>
          <p className="mt-1 text-sm text-slate-600">每张图片最大 5 MB，支持 JPG、PNG、WebP。留空保留现有素材。海报默认跟随横屏封面。</p>
          <p className="mt-1 text-sm text-slate-600">横屏图建议 16∶9，竖屏封面建议 9∶19。封面左侧、竖屏图上半部请为文字留白。仅上传可公开使用的素材。</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(weeklyImages) as WeeklyImage[]).map(name => {
            const custom = config[name].startsWith(weeklyMediaPath) && !(name === "poster" && config.poster === config.morning);
            return (
              <div key={name} className="min-w-0 border border-slate-200 p-3">
                <label htmlFor={name} className="label font-bold">{weeklyImages[name]}</label>
                <img alt={`${weeklyImages[name]}已保存的图片`} src={config[name]} className="mb-3 h-32 w-full bg-slate-50 object-contain" />
                <input className="w-full text-xs file:mr-2 file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-teal" type="file"
                  accept="image/jpeg,image/png,image/webp" id={name} name={name} />
                {custom ? (
                  <label className="mt-3 flex items-center gap-2 text-xs text-slate-600">
                    <input type="checkbox" name={`reset-${name}`} className="accent-teal" />
                    {name === "poster" ? "改为跟随封面" : "恢复默认插画"}（忽略新文件）
                  </label>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-4 border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-ink">背景音乐</h2>
        <div className="flex flex-wrap items-end gap-4">
          <label>
            <span className="label">播放选项</span>
            <select className="input rounded-none" name="musicMode" value={values.musicMode}
              onChange={event => setValues({ ...values, musicMode: event.target.value as WeeklyConfig["musicMode"] })}>
              <option value="default">内置配乐</option>
              <option value="silent">无配乐</option>
              <option value="custom">自定义配乐</option>
            </select>
          </label>
          {values.musicMode === "custom" ? (
            <>
              <label className="min-w-0">
                <span className="label">上传 MP3（最大 8 MB）</span>
                <input type="file" accept="audio/mpeg,.mp3" required={!config.musicUrl} className="input rounded-none" name="music" />
              </label>
              {config.musicUrl ? <audio className="max-w-full" preload="none" controls src={config.musicUrl} aria-label="已保存的配乐" /> : null}
            </>
          ) : null}
        </div>
        <p className="text-sm text-slate-600">配乐默认不自动播放，由学生主动开启。</p>
      </section>

      <section className="space-y-4 border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-ink">保存与发布</h2>
        {error ? <p role="alert" className="bg-red-50 p-3 text-sm text-red-800">{error} 若已选择新文件，请重新选择。</p> : null}
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="secondary-button rounded-none" name="intent" value="draft" disabled={pending}><Save size={16} />保存草稿</button>
          <button type="submit" className="secondary-button rounded-none" name="intent" value="preview" disabled={pending}><Eye size={16} />保存并预览</button>
          <button type="submit" className="primary-button rounded-none" name="intent" value="publish"
            onClick={event => { if (!window.confirm("确定立即向学生发布当前版本？")) event.preventDefault(); }}
            disabled={pending || !canPublish}><Send size={16} />{published ? "发布修改" : "立即发布"}</button>
        </div>
        {!canPublish ? <p className="text-sm text-slate-600">本期统计尚未结束，支持提前预览和定时发布。</p> : null}
        {!published ? (
          <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
            <label>
              <span className="label">定时发布（北京时间）</span>
              <input type="datetime-local" className="input rounded-none" name="schedule" value={schedule} onChange={event => setSchedule(event.target.value)} />
            </label>
            <button type="submit" name="intent" value="schedule" className="primary-button rounded-none"
              disabled={pending || !schedule || schedule < earliest}>
              <CalendarClock size={16} />保存定时发布
            </button>
            <p className="py-2 text-sm text-slate-600">最早可选 {earliest.replace("T", " ")}</p>
          </div>
        ) : null}
        {pending ? <p role="status" className="text-sm text-teal">正在保存，请稍候…</p> : null}
      </section>
    </form>
  );
}
