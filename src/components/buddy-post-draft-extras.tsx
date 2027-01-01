"use client";

import { AtSign, ImagePlus, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type RefObject } from "react";
import { buddyPostImageLimit, buddyPostImageMaxBytes, buddyPostMentionLimit, hasBuddyPostMention, type BuddyPostImageDto, type BuddyPostMentionDto, type BuddyPostPermissions } from "@/lib/buddy-post-rich-content";
import { findBuddyPostLinkTokens } from "@/lib/buddy-post-content";

type DraftImage = { id: string; url: string; file?: File };
type MentionOption = BuddyPostMentionDto & { avatarImage?: string | null };
type MentionQuery = { start: number; end: number; keyword: string };

const acceptedImageTypes = ["image/jpeg", "image/png", "image/webp"];

export function useBuddyPostDraftExtras({ permissions, textareaRef, content, setContent, onError, initialImages = [], initialMentions = [], subject = "帖子" }: {
  permissions: BuddyPostPermissions;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  content: string;
  setContent: (value: string) => void;
  onError: (message: string) => void;
  initialImages?: BuddyPostImageDto[];
  initialMentions?: BuddyPostMentionDto[];
  subject?: "帖子" | "评论";
}) {
  const [images, setImages] = useState<DraftImage[]>(initialImages);
  const [mentions, setMentions] = useState<BuddyPostMentionDto[]>(initialMentions);
  const [query, setQuery] = useState<MentionQuery | null>(null);
  const [results, setResults] = useState<MentionOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const urls = useRef(new Set<string>());
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => () => { for (const url of urls.current) URL.revokeObjectURL(url); }, []);
  useEffect(() => {
    setResults([]);
    setSearchError("");
    setLoading(false);
    if (!permissions.canMentionUsers || !query?.keyword.trim()) return;
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/buddy-posts/mentions?q=${encodeURIComponent(query.keyword)}`, { signal: controller.signal });
        const payload = await response.json() as { ok?: boolean; data?: { items: MentionOption[] }; error?: { message?: string } };
        if (!response.ok || !payload.ok || !payload.data) throw new Error(payload.error?.message || "用户搜索失败，请重试。");
        if (!controller.signal.aborted) setResults(payload.data.items);
      } catch (error) {
        if (!controller.signal.aborted) setSearchError(error instanceof Error ? error.message : "用户搜索失败，请重试。");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [permissions.canMentionUsers, query]);

  function reset(nextImages: BuddyPostImageDto[] = [], nextMentions: BuddyPostMentionDto[] = []) {
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current.clear();
    setImages(nextImages);
    setMentions(nextMentions);
    setQuery(null);
  }

  function addFiles(files: File[]) {
    if (!permissions.canPostImages) return onError("你暂未获得图片发布权限。");
    if (images.length + files.length > buddyPostImageLimit) return onError(`每条${subject}最多上传 9 张图片。`);
    if (files.some((file) => !acceptedImageTypes.includes(file.type))) return onError("图片仅支持 JPG、PNG、WebP。");
    if (files.some((file) => !file.size || file.size > buddyPostImageMaxBytes)) return onError("每张图片大小不能超过 5MB。");
    const newImages = files.map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      return { id: url, url, file };
    });
    setImages((previous) => [...previous, ...newImages]);
  }

  function removeImage(id: string) {
    if (urls.current.delete(id)) URL.revokeObjectURL(id);
    setImages((previous) => previous.filter((image) => image.id !== id));
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData.files);
    if (files.length) { event.preventDefault(); addFiles(files); return; }
    if (event.clipboardData.types.length && !event.clipboardData.types.includes("text/plain")) { event.preventDefault(); onError("仅支持文字、表情和已授权的图片。"); }
  }

  function onDrop(event: DragEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.dataTransfer.files);
    if (files.length) { event.preventDefault(); addFiles(files); return; }
    if (!event.dataTransfer.types.includes("text/plain")) { event.preventDefault(); onError("仅支持文字、表情和已授权的图片。"); }
  }

  function updateMentionQuery(value: string, cursor: number) {
    if (!permissions.canMentionUsers) return;
    const match = /@([^@\s，。！？、；：,.!?;:]{0,40})$/u.exec(value.slice(0, cursor));
    if (!match || /[A-Za-z0-9_@.-]/.test(value.charAt(match.index - 1)) || findBuddyPostLinkTokens(value.slice(0, cursor)).some((link) => match.index >= link.start && match.index < link.end)) { setQuery(null); return; }
    setQuery({ start: match.index, end: cursor, keyword: match[1] });
  }

  function insertMentionTrigger() {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? content.length;
    const end = textarea?.selectionEnd ?? content.length;
    const prefix = /[A-Za-z0-9_@.-]/.test(content.charAt(start - 1)) ? " @" : "@";
    const value = `${content.slice(0, start)}${prefix}${content.slice(end)}`;
    setContent(value);
    updateMentionQuery(value, start + prefix.length);
    requestAnimationFrame(() => { textarea?.focus(); textarea?.setSelectionRange(start + prefix.length, start + prefix.length); });
  }

  function chooseMention(option: MentionOption) {
    if (!query) return;
    const active = mentions.filter((mention) => hasBuddyPostMention(content, mention.username));
    if (!active.some((mention) => mention.recipientId === option.recipientId) && active.length >= buddyPostMentionLimit) return onError(`每条${subject}最多 @ 10 位用户。`);
    const token = `@${option.username} `;
    const value = `${content.slice(0, query.start)}${token}${content.slice(query.end)}`;
    const cursor = query.start + token.length;
    setContent(value);
    setMentions([...mentions.filter((mention) => mention.recipientId !== option.recipientId), { recipientId: option.recipientId, username: option.username, nickname: option.nickname }]);
    setQuery(null);
    requestAnimationFrame(() => { textareaRef.current?.focus(); textareaRef.current?.setSelectionRange(cursor, cursor); });
  }

  const activeMentions = mentions.filter((mention) => hasBuddyPostMention(content, mention.username));
  const newFiles = images.filter((image) => image.file).map((image) => image.file!);
  const keepImageIds = images.filter((image) => !image.file).map((image) => image.id);
  const changed = Boolean(newFiles.length || keepImageIds.join() !== initialImages.map((image) => image.id).join() || activeMentions.map((mention) => mention.recipientId).sort().join() !== initialMentions.map((mention) => mention.recipientId).sort().join());

  function requestBody(edit = false, options: Record<string, boolean> = {}): Pick<RequestInit, "headers" | "body"> {
    const mentionIds = activeMentions.map((mention) => mention.recipientId);
    if (!newFiles.length) return { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content, mentionIds, ...(edit ? { keepImageIds } : {}), ...options }) };
    const form = new FormData();
    form.set("content", content);
    form.set("mentionIds", JSON.stringify(mentionIds));
    if (edit) form.set("keepImageIds", JSON.stringify(keepImageIds));
    for (const [key, value] of Object.entries(options)) form.set(key, JSON.stringify(value));
    for (const file of newFiles) form.append("images", file);
    return { body: form };
  }

  return { permissions, subject, images, activeMentions, query, results, loading, searchError, fileInput, changed, requestBody, reset, addFiles, removeImage, onPaste, onDrop, updateMentionQuery, insertMentionTrigger, chooseMention, closeMention: () => setQuery(null) };
}

type Draft = ReturnType<typeof useBuddyPostDraftExtras>;

export function BuddyPostDraftControls({ draft, disabled }: { draft: Draft; disabled: boolean }) {
  const buttonClass = "grid size-10 shrink-0 place-items-center rounded-full text-slate-600 transition hover:bg-teal/10 hover:text-teal disabled:opacity-50";
  return <>
    {draft.permissions.canPostImages && <>
      <button title="添加图片" aria-label="添加图片" disabled={disabled || draft.images.length >= buddyPostImageLimit} type="button" className={buttonClass} onClick={() => draft.fileInput.current?.click()}><ImagePlus size={21} /></button>
      <input ref={draft.fileInput} type="file" accept={acceptedImageTypes.join(",")} multiple className="hidden" aria-label={`选择${draft.subject}图片`} disabled={disabled} onChange={(event) => { if (event.target.files) draft.addFiles(Array.from(event.target.files)); event.target.value = ""; }} />
    </>}
    {draft.permissions.canMentionUsers && <button title="@ 用户" aria-label="@ 用户" disabled={disabled} type="button" className={buttonClass} onClick={draft.insertMentionTrigger}><AtSign size={21} /></button>}
  </>;
}

export function BuddyPostDraftPreviews({ draft, disabled }: { draft: Draft; disabled: boolean }) {
  return <>
    {draft.query && draft.permissions.canMentionUsers && <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 text-xs font-semibold text-slate-500"><span>@ 用户</span><button aria-label="关闭用户选择" type="button" onClick={draft.closeMention}><X size={15} /></button></div>
      <div className="max-h-52 overflow-y-auto">
        {draft.loading ? <p className="flex items-center gap-2 p-3 text-sm text-slate-500"><Loader2 className="animate-spin" size={15} />搜索中…</p> : draft.searchError ? <p className="p-3 text-sm text-coral">{draft.searchError}</p> : draft.results.length ? draft.results.map((option) => <button key={option.recipientId} type="button" disabled={disabled} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-teal/5" onClick={() => draft.chooseMention(option)}>
          {option.avatarImage ? <img src={option.avatarImage} alt="" className="size-8 rounded-full object-cover" /> : <span className="grid size-8 shrink-0 place-items-center rounded-full bg-teal/10 text-sm text-teal">{option.nickname.slice(0, 1)}</span>}
          <span className="min-w-0"><span className="block truncate text-sm font-semibold text-ink">{option.nickname}</span><span className="block truncate text-xs text-slate-400">@{option.username}</span></span>
        </button>) : <p className="p-3 text-sm text-slate-500">{draft.query.keyword ? "没有找到用户" : "输入昵称或账号搜索"}</p>}
      </div>
    </div>}
    {draft.images.length > 0 && <div className="mt-3 grid max-w-lg grid-cols-3 gap-2 sm:grid-cols-4">
      {draft.images.map((image, index) => <div key={image.id} className="relative aspect-square overflow-hidden rounded-xl bg-slate-100"><img alt={`待发布图片 ${index + 1}`} className="h-full w-full object-cover" src={image.url} /><button title="移除图片" aria-label={`移除图片 ${index + 1}`} type="button" disabled={disabled} className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-slate-900/65 text-white hover:bg-slate-950" onClick={() => draft.removeImage(image.id)}><X size={15} /></button></div>)}
    </div>}
    {draft.activeMentions.length > 0 && <div className="mt-2 flex flex-wrap gap-2 text-xs font-medium text-teal">{draft.activeMentions.map((mention) => <span key={mention.recipientId} className="rounded-full bg-teal/10 px-2 py-1">@{mention.nickname}</span>)}</div>}
  </>;
}
