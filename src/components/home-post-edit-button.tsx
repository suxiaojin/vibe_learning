"use client";

import { Loader2, Pencil, Save, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { BuddyEmojiPicker } from "@/components/buddy-emoji-picker";
import { useAutoGrowTextarea } from "@/components/use-auto-grow-textarea";
import { canUseBuddyPostLinks } from "@/lib/buddy-post-content";
import { BuddyPostDraftControls, BuddyPostDraftPreviews, useBuddyPostDraftExtras } from "@/components/buddy-post-draft-extras";
import { buddyPostMutedMessage, type BuddyPostImageDto, type BuddyPostMentionDto, type BuddyPostPermissions } from "@/lib/buddy-post-rich-content";

export function HomePostEditButton({ postId, initialContent, initialImages, initialMentions, permissions }: { postId: string; initialContent: string; initialImages: BuddyPostImageDto[]; initialMentions: BuddyPostMentionDto[]; permissions: BuddyPostPermissions }) {
  const router = useRouter();
  const headingId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState(initialContent);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string } | null>(null);
  const draft = useBuddyPostDraftExtras({ permissions, textareaRef, content, setContent: updateContent, onError: (message) => setError({ message }), initialImages, initialMentions });
  useAutoGrowTextarea(textareaRef, content, open);

  useEffect(() => {
    if (!open || !dialogRef.current) return;
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(null), 4000);
    return () => window.clearTimeout(timer);
  }, [error]);

  function showEditor() {
    if (permissions.isMuted) return;
    setContent(initialContent);
    draft.reset(initialImages, initialMentions);
    setPickerOpen(false);
    setError(null);
    setOpen(true);
  }

  function finishClose() {
    dialogRef.current?.close();
    draft.reset(initialImages, initialMentions);
    setOpen(false);
    setPickerOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  function closeEditor() {
    if (!saving) finishClose();
  }

  function updateContent(value: string) {
    setContent(value);
    setError(canUseBuddyPostLinks(value, permissions.canPostLinks, initialContent) ? null : { message: "你暂未获得超链接发布权限。" });
  }

  function insertEmoji(emoji: string) {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? content.length;
    const end = textarea?.selectionEnd ?? content.length;
    updateContent(`${content.slice(0, start)}${emoji}${content.slice(end)}`);
    draft.closeMention();
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || (content === initialContent && !draft.changed)) return;
    if (permissions.isMuted) { setError({ message: buddyPostMutedMessage }); return; }
    if (!canUseBuddyPostLinks(content, permissions.canPostLinks, initialContent)) {
      setError({ message: "你暂未获得超链接发布权限。" });
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/buddy-posts/${postId}`, {
        method: "PATCH",
        ...draft.requestBody(true)
      });
      const payload = await response.json().catch(() => null) as { ok?: boolean; error?: { message?: string } } | null;
      if (!response.ok || !payload?.ok) throw new Error(payload?.error?.message || "保存帖子失败，请稍后重试。");
      finishClose();
      router.refresh();
    } catch (failure) {
      setError({ message: failure instanceof Error ? failure.message : "保存帖子失败，请稍后重试。" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button ref={triggerRef} aria-label="编辑帖子" title={permissions.isMuted ? buddyPostMutedMessage : "编辑帖子"} disabled={permissions.isMuted} className="grid size-9 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-teal/10 hover:text-teal focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal disabled:cursor-not-allowed disabled:opacity-40" type="button" onClick={showEditor}><Pencil size={17} /></button>
      {open && (
        <dialog ref={dialogRef} aria-labelledby={headingId} className="fixed inset-0 m-auto max-h-none w-[calc(100%-2rem)] max-w-[660px] overflow-visible border-0 bg-transparent p-0 text-ink backdrop:bg-slate-950/45" onClick={(event) => { if (event.target === event.currentTarget) closeEditor(); }} onCancel={(event) => { event.preventDefault(); if (pickerOpen) setPickerOpen(false); else closeEditor(); }}>
          <form onSubmit={save} className="flex h-[min(78dvh,560px)] flex-col overflow-hidden rounded-[24px] bg-white shadow-2xl">
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-7">
              <h2 id={headingId} className="text-lg font-bold text-ink sm:text-xl">编辑帖子</h2>
              <button type="button" aria-label="关闭帖子编辑" disabled={saving} onClick={closeEditor} className="grid size-10 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-ink disabled:opacity-50"><X size={21} /></button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7">
              <textarea ref={textareaRef} aria-label="帖子内容" aria-invalid={Boolean(error)} value={content} disabled={saving} onChange={(event) => { updateContent(event.target.value); draft.updateMentionQuery(event.target.value, event.target.selectionStart); }} onPaste={draft.onPaste} onDragOver={(event) => { if (event.dataTransfer.types.includes("Files") || !event.dataTransfer.types.includes("text/plain")) event.preventDefault(); }} onDrop={draft.onDrop} placeholder="写下你的想法…" rows={5} className="block min-h-36 w-full resize-none overflow-hidden rounded-2xl border-0 bg-slate-50 px-4 py-3 text-[15px] leading-7 text-ink outline-none focus:ring-2 focus:ring-teal/20" />
              <BuddyPostDraftPreviews draft={draft} disabled={saving} />
            </div>
            <footer className="relative shrink-0 border-t border-slate-100 bg-white px-5 py-3 sm:px-7 sm:py-4">
              {error && <p className="mb-2 rounded-xl bg-coral/10 px-3 py-2 text-sm text-coral" role="alert">{error.message}</p>}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1"><BuddyEmojiPicker placement="top" disabled={saving} open={pickerOpen} onOpenChange={setPickerOpen} onSelect={insertEmoji} /><BuddyPostDraftControls draft={draft} disabled={saving} /></div>
                <div className="flex items-center gap-2">
                  <button className="secondary-button rounded-xl text-sm" disabled={saving} type="button" onClick={closeEditor}>取消</button>
                  <button className="primary-button rounded-xl text-sm disabled:opacity-50" disabled={saving || (content === initialContent && !draft.changed)} type="submit">{saving ? <Loader2 className="animate-spin" size={17} /> : <Save size={17} />} 保存</button>
                </div>
              </div>
            </footer>
          </form>
        </dialog>
      )}
    </>
  );
}
