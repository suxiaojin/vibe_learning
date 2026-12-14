"use client";

import { useState, type ReactNode } from "react";

const previewModes = [
  { value: "private", label: "不公开" },
  { value: "stem", label: "公开题目预览" },
  { value: "analysis", label: "公开题目预览和解析" }
] as const;

type PreviewMode = (typeof previewModes)[number]["value"];

export type PreviewQuestion = {
  id: string;
  revision: string;
  initialMode: PreviewMode;
  content: ReactNode;
};

function authorizationValue(mode: PreviewMode, revision: string) {
  return mode === "private" ? mode : `${mode}:${revision}`;
}

export function PublicPastExamPreviewFields({ questions }: { questions: PreviewQuestion[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [edits, setEdits] = useState<Record<string, PreviewMode>>({});
  const [batchMode, setBatchMode] = useState<PreviewMode | "">("");
  const [appliedCount, setAppliedCount] = useState(0);
  const allSelected = selected.size === questions.length;

  function toggleQuestion(id: string, checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
    setAppliedCount(0);
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(questions.map(({ id }) => id)));
    setAppliedCount(0);
  }

  function applyBatch() {
    if (!selected.size || !batchMode) return;
    setEdits((previous) => {
      const next = { ...previous };
      for (const id of selected) next[id] = batchMode;
      return next;
    });
    setAppliedCount(selected.size);
    setSelected(new Set());
    setBatchMode("");
  }

  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap items-center gap-3 border border-slate-200 bg-slate-50 p-3">
        <button type="button" className="secondary-button rounded-none" onClick={toggleAll}>
          {allSelected ? "取消全选" : "全选题目"}
        </button>
        <p aria-live="polite" className="text-sm text-slate-600">已选 {selected.size} 题</p>
        <select aria-label="批量授权范围" className="input w-auto max-w-full rounded-none" value={batchMode}
          onChange={(event) => setBatchMode(event.currentTarget.value as PreviewMode | "")}>
          <option value="">选择批量授权范围</option>
          {previewModes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button type="button" className="secondary-button rounded-none disabled:cursor-not-allowed disabled:opacity-50"
          onClick={applyBatch} disabled={!selected.size || !batchMode}>
          应用到所选
        </button>
        {appliedCount ? <p role="status" className="w-full text-sm text-teal">已设置 {appliedCount} 题，保存公开详情后生效。</p> : null}
      </div>
      <ol className="divide-y divide-slate-200 border border-slate-200">
        {questions.map(({ id, revision, initialMode, content }, index) => (
          <li key={id} className="flex flex-wrap items-start gap-3 p-3">
            <input type="checkbox" aria-label={`选择第 ${index + 1} 题`} className="mt-1 size-4 shrink-0 accent-teal"
              checked={selected.has(id)} onChange={(event) => toggleQuestion(id, event.currentTarget.checked)} />
            {content}
            <select name={`preview-${id}`} aria-label={`第 ${index + 1} 题公开范围`} className="input w-auto max-w-full rounded-none"
              value={authorizationValue(edits[id] ?? initialMode, revision)} onChange={(event) => {
                const mode = previewModes.find(({ value }) => authorizationValue(value, revision) === event.currentTarget.value);
                if (mode) setEdits((previous) => ({ ...previous, [id]: mode.value }));
              }}>
              {previewModes.map(({ value, label }) => <option key={value} value={authorizationValue(value, revision)}>{label}</option>)}
            </select>
          </li>
        ))}
      </ol>
    </div>
  );
}
