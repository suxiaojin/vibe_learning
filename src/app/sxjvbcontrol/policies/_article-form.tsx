"use client";

import { useActionState, useRef, useState, type ChangeEvent } from "react";
import { useFormStatus } from "react-dom";
import { policyDateTimeInput, type policyArticleSchema } from "@/lib/policy-article-config";
import type { listPolicyOptions } from "@/lib/policy-articles";
import type { z } from "zod";
import { deletePolicyArticle, savePolicyDraft } from "./actions";

type Values = Omit<z.output<typeof policyArticleSchema>, "examYear"> & { examYear: string };

function DeletePolicyConfirmation({ action }: { action: () => Promise<void> }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" formAction={action} formNoValidate disabled={pending}
      className="inline-flex min-h-11 items-center rounded-none bg-red-700 px-5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">
      {pending ? "删除中…" : "确认删除"}
    </button>
  );
}

export function PolicyArticleForm({ article, currentYear, currentTime, options }: {
  article?: Omit<Values, "examYear" | "publishedAt" | "author" | "sourceName" | "sourceUrl"> & {
    id: string;
    revision: number;
    examYear: number;
    publishedAt: Date;
    author: string | null;
    sourceName: string | null;
    sourceUrl: string | null;
  };
  currentYear: number;
  currentTime: string;
  options: Awaited<ReturnType<typeof listPolicyOptions>>;
}) {
  const regions = options.filter(({ kind }) => kind === "region");
  const categories = options.filter(({ kind }) => kind === "category");
  const [values, setValues] = useState<Values>(article ? {
    title: article.title, region: article.region, examYear: String(article.examYear), category: article.category,
    author: article.author ?? "", summary: article.summary, body: article.body,
    sourceName: article.sourceName ?? "", sourceUrl: article.sourceUrl ?? "", publishedAt: policyDateTimeInput(article.publishedAt)
  } : {
    title: "", region: regions[0]?.id ?? "", examYear: String(currentYear), category: categories[0]?.id ?? "",
    author: "", summary: "", body: "", sourceName: "", sourceUrl: "", publishedAt: currentTime
  });
  const [error, action, pending] = useActionState(savePolicyDraft.bind(null, article?.id ?? null, article?.revision ?? 0), "");
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const inputStyle = "input rounded-none";
  const compactInputStyle = `${inputStyle} min-h-9 px-2.5 py-1.5`;
  const fieldStyle = "grid min-w-0 gap-1 text-sm font-semibold text-slate-700";

  function bind(name: keyof Values) {
    return {
      name, value: values[name],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
        setValues((current) => ({ ...current, [name]: event.target.value }))
    };
  }

  return (
    <form action={action} className="space-y-4 border border-slate-200 bg-white p-4 shadow-sm sm:px-5">
      {error ? <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      <div className="space-y-3">
        <label className={fieldStyle}>
          文章标题
          <input {...bind("title")} required maxLength={120} className={compactInputStyle} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.35fr)_7rem_minmax(0,1.15fr)_minmax(0,1fr)]">
          <label className={fieldStyle}>
            地区与考试
            <select {...bind("region")} className={compactInputStyle} required>
              {!regions.length ? <option value="">请先配置地区与考试</option> : null}
              {regions.map(({ id, label, isActive }) => <option value={id} key={id}>{label}{isActive ? "" : "（已停用）"}</option>)}
            </select>
          </label>
          <label className={fieldStyle}>
            考试年度
            <input {...bind("examYear")} type="number" min={2000} max={2100} required className={compactInputStyle} />
          </label>
          <label className={fieldStyle}>
            分类
            <select {...bind("category")} className={compactInputStyle} required>
              {!categories.length ? <option value="">请先配置分类</option> : null}
              {categories.map(({ id, label, isActive }) => <option value={id} key={id}>{label}{isActive ? "" : "（已停用）"}</option>)}
            </select>
          </label>
          <label className={fieldStyle}>
            作者（选填）
            <input {...bind("author")} maxLength={80} className={compactInputStyle} />
          </label>
        </div>
        <label className={fieldStyle}>
          发布时间（北京时间）
          <input {...bind("publishedAt")} type="datetime-local" required className={compactInputStyle} aria-describedby="policy-published-at-help" />
          <span id="policy-published-at-help" className="text-xs font-normal text-slate-500">用于前台展示和排序，设置未来时间不会定时发布。</span>
        </label>
        <label className={fieldStyle}>
          摘要（选填）
          <textarea {...bind("summary")} maxLength={240} rows={2} className={`${compactInputStyle} resize-y leading-5`} />
        </label>
      </div>
      <label className={fieldStyle}>
        正文
        <textarea {...bind("body")} required maxLength={60000} rows={20} aria-describedby="policy-body-help"
          className={`${inputStyle} min-h-[55vh] resize-y leading-7`} />
        <span id="policy-body-help" className="text-xs font-normal text-slate-500">可直接录入文字。留空行分段，也可以用 Markdown 的「##」写小标题、「-」写列表。</span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={fieldStyle}>
          来源名称（选填）
          <input {...bind("sourceName")} maxLength={120} className={inputStyle} />
        </label>
        <label className={fieldStyle}>
          来源链接（选填）
          <input {...bind("sourceUrl")} maxLength={1000} type="url" className={inputStyle} />
        </label>
      </div>
      <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
        {article ? <button type="button" className="secondary-button rounded-none border-red-200 text-red-700 hover:bg-red-50"
          disabled={pending} onClick={() => deleteDialog.current?.showModal()}>删除</button> : null}
        <button type="submit" name="next" value="preview" className="secondary-button rounded-none" disabled={pending}>保存并预览</button>
        <button type="submit" className="primary-button rounded-none" disabled={pending}>{pending ? "保存中…" : "保存草稿"}</button>
        {article ? (
          <dialog ref={deleteDialog} aria-labelledby="delete-policy-title" aria-describedby="delete-policy-description"
            className="w-[min(92vw,480px)] rounded-2xl border border-slate-200 bg-white p-6 text-slate-700 shadow-2xl backdrop:bg-slate-950/45">
            <h2 id="delete-policy-title" className="text-lg font-bold text-ink">确认删除文章？</h2>
            <p id="delete-policy-description" className="mt-3 break-words text-sm leading-6 text-slate-600">
              删除「{article.title}」会移除草稿及其公开版本，且无法恢复。
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" autoFocus className="secondary-button rounded-none px-5" onClick={() => deleteDialog.current?.close()}>取消</button>
              <DeletePolicyConfirmation action={deletePolicyArticle.bind(null, article.id, article.revision)} />
            </div>
          </dialog>
        ) : null}
      </div>
    </form>
  );
}
