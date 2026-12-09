"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Plus, Search, Trash2 } from "lucide-react";
import { searchIndexCommunityStudents } from "@/app/sxjvbcontrol/settings/index-homepage-actions";
import { indexCommunityMemberLimit, indexCommunityReasonLimit, type IndexConfig } from "@/lib/index-homepage-config";

type SearchResults = Awaited<ReturnType<typeof searchIndexCommunityStudents>>;

export function AdminIndexCommunityMembers({ members, labels }: {
  members: IndexConfig["community"]["members"];
  labels: { id: string; nickname: string }[];
}) {
  const [rows, setRows] = useState(() => {
    const names = new Map(labels.map(({ id, nickname }) => [id, nickname]));
    return members.map((member) => ({ ...member, nickname: names.get(member.userId) || "" }));
  });
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function search() {
    if (!query.trim() || pending) return;
    setSearchFailed(false);
    setResults(null);
    startTransition(async () => {
      try {
        setResults(await searchIndexCommunityStudents(query));
      } catch {
        setSearchFailed(true);
      }
    });
  }

  function addStudent(student: SearchResults[number]) {
    setRows((current) => {
      if (current.length >= indexCommunityMemberLimit || current.some(({ userId }) => userId === student.id)) return current;
      return [...current, { userId: student.id, nickname: student.nickname, reason: "" }];
    });
  }

  function moveStudent(index: number, offset: number) {
    setRows((current) => {
      const target = index + offset;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  return (
    <fieldset className="min-w-0 space-y-3 border-t border-slate-200 pt-4">
      <legend className="pr-3 text-sm font-bold text-ink">推荐用户</legend>
      <p className="text-sm text-slate-600">按列表顺序展示，最多推荐 {indexCommunityMemberLimit} 位学生。</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-48 flex-1 gap-1 text-sm font-semibold text-slate-700">
          搜索学生
          <input
            className="input rounded-none"
            disabled={pending}
            maxLength={80}
            onChange={(event) => {
              setQuery(event.target.value);
              setSearchFailed(false);
              setResults(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                search();
              }
            }}
            placeholder="输入昵称或用户名"
            type="search"
            value={query}
          />
        </label>
        <button className="secondary-button rounded-none" disabled={!query.trim() || pending} onClick={search} type="button">
          <Search size={16} aria-hidden />{pending ? "搜索中…" : "搜索"}
        </button>
      </div>
      {searchFailed ? <p role="status" className="text-sm text-red-600">暂时无法搜索，请重试。</p> : null}
      {results?.length === 0 ? <p role="status" className="text-sm text-slate-500">未找到匹配的学生。</p> : null}
      {results?.length ? (
        <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto border border-slate-200" aria-label="学生搜索结果">
          {results.map((student) => {
            const selected = rows.some(({ userId }) => userId === student.id);
            return (
              <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm" key={student.id}>
                <span className="break-all">{student.nickname} <span className="text-slate-500">@{student.username}</span></span>
                <button className="secondary-button rounded-none" disabled={selected || rows.length >= indexCommunityMemberLimit}
                  onClick={() => addStudent(student)} type="button"
                  aria-label={selected ? `已添加 ${student.nickname}` : `添加 ${student.nickname} @${student.username}`}>
                  <Plus size={14} aria-hidden />{selected ? "已添加" : "添加"}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <ol className="space-y-3">
        {rows.map(({ userId, nickname, reason }, index) => (
          <li className="space-y-2 border border-slate-200 bg-slate-50 p-3" key={userId}>
            <input name="communityMemberId" type="hidden" value={userId} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="break-all text-sm font-semibold text-ink">{nickname || "该账号已不可用，请移除"}</span>
              <div className="flex items-center gap-1">
                <button aria-label={`上移第 ${index + 1} 位用户`} className="secondary-button size-8 justify-center p-0" disabled={index === 0}
                  onClick={() => moveStudent(index, -1)} type="button"><ArrowUp size={15} aria-hidden /></button>
                <button aria-label={`下移第 ${index + 1} 位用户`} className="secondary-button size-8 justify-center p-0" disabled={index === rows.length - 1}
                  onClick={() => moveStudent(index, 1)} type="button"><ArrowDown size={15} aria-hidden /></button>
                <button aria-label={`移除第 ${index + 1} 位用户`} className="secondary-button size-8 justify-center p-0 text-red-600"
                  onClick={() => setRows((current) => current.filter((row) => row.userId !== userId))}
                  type="button"><Trash2 size={15} aria-hidden /></button>
              </div>
            </div>
            <label className="grid gap-1 text-sm font-semibold text-slate-700">
              推荐理由
              <textarea className="input min-h-20 rounded-none" maxLength={indexCommunityReasonLimit} name="communityMemberReason" required
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setRows((current) => current.map((row) => row.userId === userId ? { ...row, reason: value } : row));
                }}
                rows={2} value={reason} />
            </label>
          </li>
        ))}
      </ol>
    </fieldset>
  );
}
